import FirebaseAuth
import Foundation
import WidgetKit

/// Snapshot work belongs to the authenticated app. A new refresh supersedes
/// one still fetching covers, and sign-out invalidates both kinds of writes.
@MainActor
enum WidgetPublisher {
    private static var publishing: Task<Void, Never>?
    private static var audioTask: Task<Void, Never>?
    private static var reader: String? { Auth.auth().currentUser?.uid }
    /// Encoded widget thumbnails kept in memory so refreshes and audio state
    /// changes never re-decode and JPEG-compress unchanged covers.
    private nonisolated(unsafe) static let thumbnailCache: NSCache<NSString, NSData> = {
        let cache = NSCache<NSString, NSData>()
        cache.totalCostLimit = 16 * 1024 * 1024
        return cache
    }()
    /// Installed widget kinds from the last WidgetKit query, so audio updates
    /// skip encoding, disk I/O and timeline reloads when no audio widget exists.
    private static var installedKinds: Set<String>?

    static func clear() {
        publishing?.cancel()
        audioTask?.cancel()
        thumbnailCache.removeAllObjects()
        installedKinds = nil
        if let folder = WidgetFiles.folder, FileManager.default.fileExists(atPath: folder.path) {
            do { try FileManager.default.removeItem(at: folder) } catch { _ = reportError(error) }
        }
        UserDefaults(suiteName: WidgetFiles.group)?.removeObject(forKey: "pileOffset")
        WidgetCenter.shared.reloadAllTimelines()
    }

    static func refresh(_ dashboard: Dashboard, dashboardAt: Date, releases: [HomeRelease], discoveries: MonthlyDiscoveries?, owner: String) {
        guard owner == reader else { return }
        publishing?.cancel()
        publishing = Task {
            do {
                try await Task.sleep(for: .milliseconds(300))
                let configs = try await WidgetCenter.shared.currentConfigurations()
                let installed = Set(configs.map(\.kind))
                installedKinds = installed
                let stats = installed.contains(ShelfKind.statistics.identifier)
                var shelf = WidgetShelf()
                var covers: [String: URL] = [:]
                func tile(_ book: Book, id: String? = nil) -> WidgetBook {
                    let key = id ?? book.id
                    covers[key] = book.coverURL
                    return WidgetBook(id: key, title: book.title, subtitle: book.authorLine,
                                      page: book.currentPage, pages: book.pageCount,
                                      percentage: book.pageProgress ?? book.listeningProgress, asin: book.audibleAsin)
                }
                shelf.dashboardAt = dashboardAt
                if let latest = dashboard.reading.first {
                    let book = tile(latest)
                    if latest.format == .audiobook {
                        let duration = Double(latest.durationMinutes ?? 0) * 60
                        shelf.audio = WidgetAudio(book: book, elapsed: duration * Double(latest.listeningProgress ?? 0) / 100,
                                                  duration: duration, updated: .distantPast)
                    } else {
                        shelf.reading = [book]
                    }
                }
                shelf.pile = dashboard.toRead.map { tile($0) }
                shelf.pileCount = dashboard.toReadCount
                shelf.year = dashboard.currentYear
                shelf.read = dashboard.readThisYear
                shelf.pages = dashboard.pagesThisYear
                shelf.hours = dashboard.hoursThisYear
                let calendar = Calendar(identifier: .gregorian)
                shelf.releases = releases.compactMap { release -> WidgetBook? in
                    guard let raw = release.date, raw.count == 10 else { return nil }
                    let parts = raw.split(separator: "-").compactMap { Int($0) }
                    guard parts.count == 3, let date = calendar.date(from: DateComponents(
                        year: parts[0], month: parts[1], day: parts[2]
                    )), date >= calendar.startOfDay(for: .now) else { return nil }
                    let book = HomePage.releaseTile(release)
                    var result = tile(book, id: release.id)
                    result.date = date
                    if let series = book.series, let volume = series.volume {
                        result.title = series.name
                        result.subtitle = String(localized: "Tome \(volume)")
                    }
                    return result
                }.sorted { ($0.date ?? .distantFuture) < ($1.date ?? .distantFuture) }
                shelf.discoveryMonth = discoveries?.month ?? ""
                shelf.discoveries = (discoveries?.suggestions ?? []).prefix(5).map { suggestion in
                    var result = tile(suggestion.cover, id: suggestion.id)
                    result.reason = suggestion.reason
                    return result
                }
                if stats, shelf.read > 0 {
                    do {
                        let data = try await GraphQLHelpers.fetch(
                            GraphQLClient.shared.apollo,
                            query: ShioriGraphQL.WidgetReadingYearQuery(timeZone: TimeZone.current.identifier)
                        ).dashboard
                        if data.currentYear == shelf.year {
                            shelf.months = data.booksPerMonth
                            shelf.finished = data.recentFinishes.map { item in
                                covers[item.id] = item.coverUrl.flatMap(URL.init(string:))
                                return WidgetBook(id: item.id, title: item.title)
                            }
                        }
                    } catch {
                        guard !Task.isCancelled else { return }
                        _ = reportError(error)
                        if let last = WidgetFiles.read(WidgetShelf.self, "shelf"), last.year == shelf.year,
                           last.read == shelf.read {
                            shelf.finished = last.finished
                            shelf.months = last.months
                        }
                    }
                }
                try Task.checkCancellation()
                var requested = Set<String>()
                if installed.contains(ShelfKind.reading.identifier) || installed.contains(ShelfKind.overview.identifier) {
                    if let id = (shelf.audio?.book ?? shelf.reading.first)?.id { requested.insert(id) }
                }
                if installed.contains(ShelfKind.pile.identifier) || installed.contains(ShelfKind.overview.identifier) {
                    requested.formUnion(shelf.pile.map(\.id))
                }
                if installed.contains(ShelfKind.overview.identifier) {
                    requested.formUnion(shelf.discoveries.map(\.id))
                }
                if installed.contains(ShelfKind.releases.identifier) {
                    requested.formUnion(shelf.releases.prefix(10).map(\.id))
                }
                if stats { requested.formUnion(shelf.finished.map(\.id)) }
                let existing = WidgetFiles.read(WidgetShelf.self, "shelf")
                let ready = await thumbnails(shelf, covers: covers, requested: requested)
                guard !Task.isCancelled, owner == reader else { return }
                var previous = existing
                guard previous != ready else { return }
                // A fresh dashboard supersedes older playback even when its
                // cards are unchanged. Only reload if the visible data changed
                // and at least one widget is installed.
                let player = WidgetFiles.read(WidgetAudio.self, "audio")
                previous = previous?.merging(player)
                previous?.dashboardAt = ready.dashboardAt
                try WidgetFiles.save(ready, "shelf")
                if !installed.isEmpty, previous != ready.merging(player) {
                    WidgetCenter.shared.reloadAllTimelines()
                }
            } catch {
                if !isCancellation(error) { _ = reportError(error) }
            }
        }
    }

    private nonisolated static func thumbnail(_ url: URL, size: Int) async -> Data? {
        let key = "\(CoverImages.key(for: url))@\(size)" as NSString
        if let cached = thumbnailCache.object(forKey: key) {
            return cached as Data
        }
        do {
            guard let data = try await CoverImages.load(url, maxPixelSize: size).jpegData(compressionQuality: 0.82)
            else { return nil }
            thumbnailCache.setObject(data as NSData, forKey: key, cost: data.count)
            return data
        } catch {
            // A missing cover has the same typographic fallback as the library.
            return nil
        }
    }

    private nonisolated static func thumbnails(_ source: WidgetShelf, covers: [String: URL], requested: Set<String>) async -> WidgetShelf {
        var result = source
        var pictures: [String: Data] = [:]
        let small = Set(source.finished.map(\.id))
        let keys = Array(covers.keys)
        for start in stride(from: 0, to: keys.count, by: 4) {
            if Task.isCancelled { return source }
            await withTaskGroup(of: (String, Data?).self) { group in
                for id in keys[start...].prefix(4) {
                    guard let url = covers[id], requested.contains(id) || CoverImages.hasLocalCopy(url) else { continue }
                    group.addTask { (id, await thumbnail(url, size: small.contains(id) ? 96 : 360)) }
                }
                for await (key, picture) in group { pictures[key] = picture }
            }
        }
        func illustrated(_ book: WidgetBook) -> WidgetBook {
            var book = book
            book.cover = pictures[book.id] ?? book.cover
            return book
        }
        result.reading = source.reading.map(illustrated)
        result.pile = source.pile.map(illustrated)
        result.finished = source.finished.map(illustrated)
        result.releases = source.releases.map(illustrated)
        result.discoveries = source.discoveries.map(illustrated)
        if let audio = source.audio { result.audio?.book = illustrated(audio.book) }
        return result
    }

    static func publishAudio(_ player: AudiblePlayer) {
        guard WidgetPlayback.active === player, let owner = reader else { return }
        audioTask?.cancel()
        func hasAudioWidget(_ kinds: Set<String>) -> Bool {
            kinds.contains(ShelfKind.reading.identifier) || kinds.contains(ShelfKind.overview.identifier)
        }
        func reloadReading() {
            WidgetCenter.shared.reloadTimelines(ofKind: ShelfKind.reading.identifier)
            WidgetCenter.shared.reloadTimelines(ofKind: ShelfKind.overview.identifier)
        }
        guard let title = player.title else {
            if let file = WidgetFiles.folder?.appending(path: "audio"), FileManager.default.fileExists(atPath: file.path) {
                do { try FileManager.default.removeItem(at: file) } catch { _ = reportError(error) }
            }
            if installedKinds.map(hasAudioWidget) ?? true { reloadReading() }
            return
        }
        let progress = player.progress
        let book = WidgetBook(id: title.bookID ?? title.asin, title: title.title,
                              subtitle: title.subtitle ?? "", asin: title.asin)
        var audio = WidgetAudio(book: book, playing: player.isPlaying,
                                elapsed: progress.elapsed, duration: progress.duration,
                                listenedAt: player.widgetActivity)
        audioTask = Task {
            let kinds: Set<String>
            if let cached = installedKinds {
                kinds = cached
            } else if let configs = try? await WidgetCenter.shared.currentConfigurations() {
                kinds = Set(configs.map(\.kind))
                installedKinds = kinds
            } else {
                kinds = [ShelfKind.reading.identifier]
            }
            guard !Task.isCancelled, owner == reader, hasAudioWidget(kinds) else { return }
            if let url = title.coverURL { audio.book.cover = await thumbnail(url, size: 360) }
            if audio.book.cover == nil, let previous = WidgetFiles.shelf()?.audio, previous.book.asin == title.asin {
                audio.book.cover = previous.book.cover
            }
            guard !Task.isCancelled, owner == reader else { return }
            do {
                try WidgetFiles.save(audio, "audio")
                reloadReading()
            } catch { _ = reportError(error) }
        }
    }
}

@MainActor
enum WidgetPlayback {
    private(set) static var active: AudiblePlayer?

    static func player() -> AudiblePlayer {
        if let active { return active }
        let player = AudiblePlayer(restoresLastTitle: true)
        active = player
        return player
    }

    static func clear() {
        let previous = active
        active = nil
        previous?.stop()
        LastListenedTitle().value = nil
    }

    static func control(asin: String, skip: Int) {
        guard Auth.auth().currentUser != nil, let book = WidgetFiles.shelf()?.audio?.book,
              book.asin == asin else { return }
        let player = player()
        let card = SnapshotCache<Dashboard>("dashboard", version: 5).read()?.reading.first { $0.audibleAsin == asin }
        let title = ListeningTitle(asin: asin, title: book.title, subtitle: book.subtitle,
                                   coverURL: card?.coverURL, bookID: book.id)
        if skip != 0 {
            player.skipFromWidget(by: Double(skip), in: title)
        } else if player.title?.asin == asin {
            player.togglePlayPause()
        } else {
            player.play(title)
        }
    }
}

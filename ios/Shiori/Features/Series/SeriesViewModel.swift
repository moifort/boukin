import SwiftUI

/// One saga's screen: its catalogue, the volumes the reader holds — the
/// friend's, on their shelf — what the reader thinks of it, and what Découvrir
/// found of it in the edition opened.
@MainActor
@Observable
final class SeriesViewModel {
    /// The edition opened — the saga in one language — as the server handed
    /// it out. Never built here: the language is read off what it loads.
    let seriesId: String
    /// The friend whose shelf the saga was opened from: where it stands is
    /// theirs, and nothing changes the reader's library.
    let friend: SeriesFriend?

    private(set) var series: BookSeries? {
        didSet { keepSnapshot() }
    }
    /// Every volume of the saga the reader holds — the friend, on their
    /// shelf — numbered or not.
    private(set) var owned: [Book] = [] {
        didSet { keepSnapshot() }
    }
    /// The reader's own volumes, on a friend's shelf: a volume the friend
    /// lacks opens the reader's copy when they hold it.
    private var mine: [Book] = [] {
        didSet { keepSnapshot() }
    }
    /// What the reader holds of the saga, on whichever shelf it was opened.
    private var held: [Book] { friend == nil ? owned : mine }
    private(set) var opinion: SeriesOpinion? {
        didSet { keepSnapshot() }
    }
    private(set) var isLoading = true
    var errorMessage: String?
    /// The volume being added, its "+" turning.
    private(set) var addingTitle: String?
    /// A rating, a heart or the removal is on its way.
    private(set) var isSaving = false
    /// The AI is building the catalogue of a saga nobody had catalogued: the
    /// volumes held are on screen meanwhile, and every action stays at hand.
    private(set) var isCataloguing = false
    /// The AI is looking for the saga's next volume in an edition nobody
    /// watched yet.
    private(set) var isLookingUpReleases = false
    /// The next volume announced in the edition opened. Last opening's at
    /// once, brought up to date underneath.
    private(set) var releases: SagaReleases? {
        didSet { keepSnapshot() }
    }

    let proposal: SeriesProposal?
    private let client: SeriesClient

    init(
        seriesId: String,
        proposal: SeriesProposal?,
        friend: SeriesFriend?,
        client: SeriesClient,
        caching: Bool = true
    ) {
        self.seriesId = seriesId
        self.proposal = proposal
        self.friend = friend
        self.client = client
        let shelf = friend.map { "-friend-\($0.id)" } ?? ""
        cache = caching ? SnapshotCache("series-\(seriesId)\(shelf)", version: 2) : nil
        if let snapshot = cache?.read() {
            series = snapshot.series
            owned = snapshot.owned
            mine = snapshot.mine ?? []
            opinion = snapshot.opinion
            releases = snapshot.releases
        }
    }

    /// What the screen showed last, one file per saga and shelf. Nil in tests,
    /// which must neither read nor leave a snapshot.
    private let cache: SnapshotCache<Snapshot>?

    struct Snapshot: Codable, Sendable {
        var series: BookSeries?
        var owned: [Book]
        var opinion: SeriesOpinion?
        var releases: SagaReleases?
        /// Optional so the snapshots written before it still decode.
        var mine: [Book]?
    }

    @ObservationIgnored private var snapshotPending = false

    /// Whatever the screen now shows goes to disk, for its next opening.
    /// Coalesced onto the next turn of the main actor so a load that updates
    /// several fields in a row encodes and writes once.
    private func keepSnapshot() {
        guard cache != nil, !snapshotPending else { return }
        snapshotPending = true
        Task { @MainActor in
            self.snapshotPending = false
            guard let cache = self.cache, self.series != nil || !self.owned.isEmpty else { return }
            let snapshot = Snapshot(
                series: self.series,
                owned: self.owned,
                opinion: self.opinion,
                releases: self.releases,
                mine: self.mine
            )
            Task.detached { cache.write(snapshot) }
        }
    }

    /// Something on screen already, the snapshot or an earlier load: a
    /// refresh slides into place over it, and its failure says nothing.
    private var isShowing: Bool { series != nil || !owned.isEmpty }

    /// The language of the edition opened, as its catalogue or a volume held
    /// says it; nil until the screen has loaded.
    var language: BookLanguage? { series?.language ?? owned.first?.language ?? idLanguage }

    /// The edition's language as the id names it after its `~`.
    private var idLanguage: BookLanguage? {
        seriesId.lastIndex(of: "~").flatMap { BookLanguage(rawValue: String(seriesId[seriesId.index(after: $0)...])) }
    }

    var isFavorite: Bool { favoriteAhead ?? (opinion?.favorite == true) }
    /// The heart as tapped, drawn before the server answers; dropped once it
    /// did, the opinion then saying the same, or what it was if refused.
    private var favoriteAhead: Bool?
    var isFollowed: Bool { followedAhead ?? opinion?.follows(language) ?? true }

    /// The bell's state as the reader last set it, drawn before the server
    /// answers so the bell rings without a wait. Cleared once every call made
    /// from it has come back.
    private var followedAhead: Bool?
    private var followCallsInFlight = 0

    /// What the saga is read as: the format of the volumes held — a manga
    /// stays a manga, whatever an import took its other volumes for — else a
    /// recording for a saga heard, a book otherwise.
    var takenFormat: BookFormat {
        (owned.first(where: \.format.isDrawn) ?? owned.first)?.format ?? (series?.isAudio == true ? .audiobook : .book)
    }

    /// The highest number among the volumes the reader holds: where the count
    /// sheet starts, since the saga has at least that many.
    var highestOwnedVolume: Int { owned.compactMap(\.series?.volume).max() ?? 0 }

    /// The volume a saga is started with: the first of the spine already out
    /// in the edition opened.
    var firstVolume: Volume? {
        guard let series else { return nil }
        let year = Calendar.current.component(.year, from: .now)
        let datedUpTo = series.spine.datedUpTo(in: language, catalogedAt: series.catalogedAt)
        return series.spine.first { !$0.isForthcoming(asOf: year, in: language, datedUpTo: datedUpTo) }
    }

    /// Whether the AI is preparing something for this screen: its catalogue
    /// or the releases to come.
    var isGenerating: Bool { isCataloguing || isLookingUpReleases }

    /// The saga's name, from the catalogue or else from a volume held.
    var name: String { series?.name ?? owned.first?.series?.name ?? proposal?.name ?? "" }

    /// The recording of a saga, by its id: a key ending in `--audio`.
    var isHeardEdition: Bool { seriesId.heardSaga }

    /// The same saga read rather than heard, in the same language: where a
    /// recording with nothing out yet sends the reader.
    var printedEdition: SeriesDestination {
        let printed = SeriesEdition(language: idLanguage, format: .book).seriesId(from: seriesId)
        let author = series?.author ?? owned.first?.authors.first ?? proposal?.author
        return SeriesDestination(seriesId: printed, proposal: author.map { SeriesProposal(name: name, author: $0) })
    }

    // MARK: - Loading

    /// One request for the whole screen: the catalogue, the opinion and the
    /// volumes held, so the screen draws once rather than filling in.
    func load() async {
        isLoading = true
        defer { isLoading = false }
        if let friend {
            await loadFriendShelf(friend)
            return
        }
        do {
            let screen = try await client.screen(seriesId, proposal)
            withAnimation(isShowing ? .smooth : nil) {
                series = screen.series
                opinion = screen.opinion
                owned = screen.owned
            }
        } catch {
            guard !isCancellation(error) else { return }
            if isShowing { _ = reportError(error) } else { errorMessage = reportError(error) }
        }
    }

    /// Builds the catalogue of a saga the screen found awaiting one: the
    /// volumes held stay on screen while the AI writes it, then it slides in.
    /// Nil from the model leaves the saga uncatalogued, as a first opening that
    /// waited would have.
    func buildCatalogueIfAwaiting() async {
        guard series?.isAwaitingCatalogue == true, !isCataloguing else { return }
        isCataloguing = true
        defer { isCataloguing = false }
        do {
            let built = try await client.catalogue(seriesId, proposal)
            withAnimation(.smooth) { series = built }
        } catch {
            _ = reportError(error)
        }
    }

    /// The catalogue, with the friend's volumes, stars and heart in place of
    /// the reader's own.
    private func loadFriendShelf(_ friend: SeriesFriend) async {
        do {
            let screen = try await client.friendScreen(friend.id, seriesId)
            mine = screen.mine
            withAnimation(isShowing ? .smooth : nil) {
                series = screen.series
                owned = screen.saga?.volumes ?? []
                opinion = screen.saga.map {
                    SeriesOpinion(seriesId: seriesId, rating: $0.rating, favorite: $0.favorite)
                }
            }
        } catch {
            guard !isCancellation(error) else { return }
            if isShowing { _ = reportError(error) } else { errorMessage = reportError(error) }
        }
    }

    /// What Découvrir found of the saga, for the edition the reader opened —
    /// looked up on the spot when nobody ever did. Not drawn on a friend's
    /// shelf.
    func loadReleases() async {
        guard friend == nil else { return }
        let key = seriesId
        if releases == nil { releases = SagaReleasesCache.entries[key] }
        do {
            var fetched = try await client.releases(seriesId)
            withAnimation(releases == nil ? nil : .smooth) { releases = fetched }
            // Nobody ever looked the saga up in this edition: it is looked up
            // now, and the section slides in when the web has answered.
            if !fetched.watched {
                isLookingUpReleases = true
                defer { isLookingUpReleases = false }
                fetched = try await client.lookUpReleases(seriesId)
                withAnimation(.smooth) { releases = fetched }
            }
            SagaReleasesCache.entries[key] = fetched
        } catch {
            // A bonus on this screen: the failure is reported, not shown.
            _ = reportError(error)
        }
    }

    // MARK: - The reader's opinion

    // The server answers with the opinion as it now stands, so the screen takes
    // that rather than guessing: a rating taken back may leave a heart behind.

    /// Zero stars takes the rating back.
    func rate(_ stars: Double) async {
        await changeOpinion(showing: {
            $0.rating = stars == 0 ? nil : stars
            if stars < 3 { $0.favorite = false }
        }) { [client, seriesId] in
            stars == 0 ? try await client.removeRating(seriesId) : try await client.rate(seriesId, stars)
        }
    }

    /// Only the edition opened: the French row set aside says nothing of the
    /// English one.
    /// Set in the background, no scrim over the page: the bell swings at
    /// once and turns back only if the server refuses.
    func setFollowed(_ followed: Bool) async {
        followedAhead = followed
        followCallsInFlight += 1
        defer {
            followCallsInFlight -= 1
            if followCallsInFlight == 0 { followedAhead = nil }
        }
        do {
            let saved = try await client.setFollowed(seriesId, followed)
            // A later tap's answer is the one that counts.
            if followedAhead == followed { opinion = saved }
        } catch {
            errorMessage = reportError(error)
        }
    }

    func setFavorite(_ favorite: Bool) async {
        favoriteAhead = favorite
        defer { favoriteAhead = nil }
        let before = opinion
        var ahead = opinion ?? SeriesOpinion(seriesId: seriesId)
        ahead.favorite = favorite
        if favorite, (ahead.rating ?? 0) < 3 { ahead.rating = 5 }
        withAnimation(.snappy) { opinion = ahead }
        do {
            opinion = try await client.setFavorite(seriesId, favorite)
        } catch {
            withAnimation(.snappy) { opinion = before }
            errorMessage = reportError(error)
        }
    }

    /// The stars as tapped, drawn at once with no scrim over the page; a
    /// refusal puts them back as they were.
    private func changeOpinion(
        showing shown: (inout SeriesOpinion) -> Void,
        _ change: @escaping @Sendable () async throws -> SeriesOpinion
    ) async {
        let before = opinion
        if var ahead = opinion {
            shown(&ahead)
            withAnimation(.snappy) { opinion = ahead }
        }
        do {
            opinion = try await change()
        } catch {
            withAnimation(.snappy) { opinion = before }
            errorMessage = reportError(error)
        }
    }

    /// The reader's own count, for a saga nobody catalogued; the provisional
    /// catalogue it gives rise to is read again. Answers the message to show,
    /// or nil once saved.
    func declareVolumeCount(_ count: Int) async -> String? {
        do {
            opinion = try await client.declareVolumeCount(seriesId, count)
            await load()
            return nil
        } catch {
            return reportError(error)
        }
    }

    // MARK: - The saga itself

    /// The edition this screen shows, and no other. True once removed.
    func delete() async -> Bool {
        isSaving = true
        defer { isSaving = false }
        do {
            try await client.delete(seriesId)
            cache?.forget()
            return true
        } catch {
            errorMessage = reportError(error)
            return false
        }
    }

    /// The saga corrected from its edit form; the volumes held are read again,
    /// since the format and a name the catalogue lacks are theirs. Answers the
    /// message to show, or nil once saved.
    func correct(_ correction: SeriesCorrection) async -> String? {
        do {
            let corrected = try await client.correct(seriesId, correction)
            if let corrected { series = corrected }
            await load()
            return nil
        } catch {
            return reportError(error)
        }
    }

    func mergeCandidates() async throws -> [FollowedSeries] {
        try await client.mergeCandidates()
    }

    /// Folds this edition into the saga picked. Answers the message to show,
    /// or nil once merged.
    func merge(into target: FollowedSeries) async -> String? {
        do {
            try await client.merge(seriesId, target.seriesId)
            return nil
        } catch {
            return reportError(error)
        }
    }

    /// The genre corrected on one volume; the server carries it to every
    /// volume, and every volume on screen takes the answer, field by field as
    /// the server does. Answers the message to show, or nil once saved.
    func correctGenre(_ correction: BookCorrection) async -> String? {
        guard let volume = owned.first else { return nil }
        do {
            let updated = try await client.updateBook(volume.id, correction)
            owned = owned.map { book in
                var book = book
                if correction.genre != nil { book.genre = updated.genre }
                if correction.subgenres != nil { book.subgenres = updated.subgenres }
                return book
            }
            return nil
        } catch {
            return reportError(error)
        }
    }

    func subgenres() async -> [String] {
        (try? await client.subgenres()) ?? []
    }

    // MARK: - Adding a volume

    /// Adds a missing volume as a full record, filed under this saga at its
    /// number, so its row turns into the reader's book at once.
    ///
    /// A recording takes Audible's own record of it through the reader's
    /// account. Otherwise — no account, a recording Audible does not sell, a
    /// book — the volume is looked up as the volume it is, which spends a
    /// scan, and added with what the catalogue knows when the lookup cannot run.
    /// `hidden`: « Ne pas partager » was ticked, the volume is kept from
    /// friends from its first write.
    /// Says why it was refused, nil once it is in.
    @discardableResult
    func add(
        _ volume: Volume, author: String, as format: BookFormat? = nil, status: ReadingStatus = .toRead,
        hidden: Bool = false
    ) async -> String? {
        addingTitle = volume.title
        defer { addingTitle = nil }
        let format = format ?? takenFormat
        if format == .audiobook, volume.kind == .main, let number = volume.number,
           let heard = await addHeard(number: number, status: status, hidden: hidden) {
            took(heard)
            return nil
        }
        // A saga read on the Kindle goes on being read there.
        let media = held.first { $0.format != .audiobook }
            .map(\.media).flatMap { $0.isEmpty ? nil : $0 } ?? [.print]
        let membership = SeriesMembership(
            id: seriesId,
            name: series?.name ?? owned.first?.series?.name ?? volume.title,
            volume: volume.number,
            kind: volume.kind
        )
        let edition = language
        var draft = BookDraft(title: volume.title, authors: [author], format: format, media: media)
        // Filed here whatever the lookup answers, in the edition of this row:
        // a volume added without one would open a second row on the Series tab.
        draft.series = membership
        draft.language = edition
        draft.status = status
        draft.hidden = hidden
        // A provisional volume is titled after its saga and has no title to
        // look up: it is added bare, at its number, and described later.
        let lookUp: BookAddition.LookUp? = series?.isProvisional == true
            ? nil
            : .volume(
                title: volume.title,
                author: author,
                membership: membership,
                format: format,
                media: media,
                language: edition
            )
        do {
            took(try await client.addBook(draft, lookUp))
            return nil
        } catch {
            errorMessage = reportError(error)
            return errorMessage
        }
    }

    /// A volume just added joins the reader's: the ones listed, or on a
    /// friend's shelf, whose list is the friend's, the ones kept beside it.
    private func took(_ book: Book) {
        if friend == nil { owned.append(book) } else { mine.append(book) }
    }

    /// The reader's own copy of a volume the friend lacks. Nil on the reader's
    /// own saga, where what they hold is listed as such.
    func copy(of volume: DiscoveredVolume) -> Book? {
        mine.copy(of: volume, heard: takenFormat == .audiobook)
    }

    /// By title too: readers file an annex under another kind than the
    /// catalogue's, as the saga's page places them.
    func copy(of annex: Volume) -> Book? {
        mine.first { book in
            guard (book.format == .audiobook) == (takenFormat == .audiobook) else { return false }
            return annex.matches(book) || book.series?.isAnnex == true
                && book.title.compare(annex.title, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
        }
    }

    /// Audible's record of a volume, moved to the books read when it was
    /// heard already; nil when Audible could not give it, and the volume is
    /// then added as a book is.
    private func addHeard(number: Int, status: ReadingStatus, hidden: Bool) async -> Book? {
        var heard: Book
        do {
            heard = try await client.addAudibleVolume(seriesId, number, hidden)
        } catch {
            let code = (error as? APIError)?.domainCode
            if code != "NOT_FOUND" && code != "AUDIBLE_NOT_CONNECTED" { _ = reportError(error) }
            return nil
        }
        track(.bookAdded(source: .series))
        // Failing the move, it stays on the pile rather than being added twice.
        if status != .toRead {
            do {
                heard = try await client.setStatus(heard.id, status)
            } catch {
                errorMessage = reportError(error)
            }
        }
        return heard
    }

    // MARK: - Announced volumes

    /// The page of a volume the release watch announced in the edition opened:
    /// what Découvrir knows of it when it is the next one, else what the
    /// catalogue keeps of the announcement. Nil for a volume the watch never
    /// found in that edition.
    func announcedVolume(_ volume: Volume) -> DiscoveredVolume? {
        guard volume.kind == .main, let number = volume.number,
              let release = language.flatMap({ volume.release(in: $0) })
        else { return nil }
        if let next = releases?.next, next.number == number { return next }
        return DiscoveredVolume(
            number: number,
            title: release.title,
            date: release.date,
            isbn13: nil,
            coverURL: release.coverURL
        )
    }

    /// The page of a volume of the saga the reader lacks: the announcement
    /// when the release watch found one, else what the catalogue keeps of it —
    /// its title, date and cover in the edition opened, or its title and year.
    /// Nil for an annex, which has no number to file it at.
    func unownedVolume(_ volume: Volume) -> DiscoveredVolume? {
        if let announced = announcedVolume(volume) { return announced }
        guard volume.kind == .main, let number = volume.number else { return nil }
        let release = language.flatMap { volume.release(in: $0) }
        let edition = language.flatMap { volume.edition(in: $0) }
        let forthcoming = volume.isForthcoming(
            asOf: Calendar.current.component(.year, from: .now),
            in: language,
            datedUpTo: series.flatMap { $0.spine.datedUpTo(in: language, catalogedAt: $0.catalogedAt) }
        )
        return DiscoveredVolume(
            number: number,
            title: release?.title ?? edition?.title ?? volume.title,
            date: release?.date ?? volume.publishedIn.map(String.init),
            isbn13: nil,
            coverURL: release?.coverURL ?? edition?.coverURL,
            isOut: !forthcoming
        )
    }

    /// The saga as the announced volume's page reads it: the edition opened.
    var announcedSaga: SagaDiscovery? {
        guard let series else { return nil }
        let followed = FollowedSeries(
            seriesId: seriesId,
            name: series.name,
            isAudio: series.isAudio,
            author: series.author,
            language: language,
            state: nil,
            genre: owned.first?.genre,
            ownedCount: held.count,
            openedFormat: takenFormat
        )
        return SagaDiscovery(series: followed, releases: releases ?? SagaReleases(watched: true, next: nil))
    }
}

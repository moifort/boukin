import Foundation

enum ShelfKind: String, CaseIterable, Sendable {
    case reading, pile, releases, statistics, overview
    var identifier: String { "Boukin." + rawValue }
}

struct WidgetBook: Codable, Identifiable, Equatable, Sendable {
    var id: String
    var title: String
    var subtitle = ""
    var cover: Data?
    var page: Int?
    var pages: Int?
    var percentage: Int?
    var date: Date?
    var reason: String?
    var asin: String?

    var percent: Int? {
        if let page, let pages, pages > 0 {
            return min(100, max(0, Int((100 * Double(page) / Double(pages)).rounded())))
        }
        return percentage
    }
}

struct WidgetAudio: Codable, Equatable, Sendable {
    var book: WidgetBook
    var playing = false
    var elapsed: Double = 0
    var duration: Double = 0
    var updated = Date.now
    /// Restoring a paused player or fetching artwork is not a new listening.
    var listenedAt: Date?
}

struct WidgetShelf: Codable, Equatable, Sendable {
    var reading: [WidgetBook] = []
    var dashboardAt: Date?
    var pile: [WidgetBook] = []
    var pileCount = 0
    var releases: [WidgetBook] = []
    var discoveries: [WidgetBook] = []
    var discoveryMonth = ""
    var year = 0
    var read = 0
    var pages = 0
    var hours = 0
    var months: [Int] = []
    var finished: [WidgetBook] = []
    var audio: WidgetAudio?

    /// The dashboard already orders both formats by activity. Only actual
    /// playback since that request can put another title ahead of its first.
    func merging(_ player: WidgetAudio?) -> Self {
        guard var player, let asin = player.book.asin else { return self }
        let sameRecording = audio?.book.asin == asin
        let newer = (player.listenedAt ?? .distantPast) > (dashboardAt ?? .distantPast)
        guard newer || (sameRecording && player.duration > 0) else { return self }
        var result = self
        if sameRecording, let current = audio {
            player.book.id = current.book.id
            if player.book.cover == nil { player.book.cover = current.book.cover }
        }
        result.reading = []
        result.audio = player
        return result
    }

    func current(at date: Date, offset: Int) -> Self {
        var result = self
        let calendar = Calendar(identifier: .gregorian)
        result.releases = releases.filter { ($0.date ?? .distantPast) >= calendar.startOfDay(for: date) }
        if calendar.component(.year, from: date) != year {
            result.year = calendar.component(.year, from: date)
            result.read = 0
            result.pages = 0
            result.hours = 0
            result.months = []
            result.finished = []
        }
        var utc = calendar
        utc.timeZone = .gmt
        if discoveryMonth != Self.month(date, in: utc) { result.discoveries = [] }
        if !pile.isEmpty {
            let split = offset % pile.count
            result.pile = Array(pile[split...] + pile[..<split])
        }
        return result
    }

    static func month(_ date: Date, in calendar: Calendar) -> String {
        String(format: "%04d-%02d", calendar.component(.year, from: date), calendar.component(.month, from: date))
    }
}

/// The app writes thumbnails, never credentials or signed URLs. Each file is
/// replaced in one operation so an extension cannot read a half-written shelf.
enum WidgetFiles {
    static let group = "group.com.polyforms.shiori.app"
    static var folder: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appending(path: "Library/Caches/BoukinWidgets", directoryHint: .isDirectory)
    }

    static func read<T: Decodable>(_ type: T.Type, _ name: String) -> T? {
        guard let url = folder?.appending(path: name), let data = try? Data(contentsOf: url) else { return nil }
        return try? PropertyListDecoder().decode(type, from: data)
    }

    static func save<T: Encodable>(_ value: T, _ name: String) throws {
        guard let folder else { throw CocoaError(.fileNoSuchFile) }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let data = try PropertyListEncoder().encode(value)
        try data.write(to: folder.appending(path: name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func shelf() -> WidgetShelf? {
        guard var shelf = read(WidgetShelf.self, "shelf") else { return nil }
        // Previous snapshots kept a separate audio pick regardless of recency.
        if shelf.dashboardAt == nil, !shelf.reading.isEmpty { shelf.audio = nil }
        return shelf.merging(read(WidgetAudio.self, "audio"))
    }

    static var offset: Int { UserDefaults(suiteName: group)?.integer(forKey: "pileOffset") ?? 0 }
}

struct WidgetRoute: Identifiable, Equatable {
    let id = UUID()
    enum Destination: String { case book, progress, pile, audio, release, statistics, discovery, home }
    let destination: Destination
    let item: String?
    /// What the alert tapped said, which names the release it told: never in
    /// a widget's link.
    let alert: String?

    init(_ destination: Destination, _ item: String? = nil, alert: String? = nil) {
        self.destination = destination
        self.item = item
        self.alert = alert
    }

    init?(url: URL) {
        guard url.scheme == "shiori", url.host() == "widget",
              let destination = Destination(rawValue: url.lastPathComponent) else { return nil }
        self.init(destination, URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?.first(where: { $0.name == "id" })?.value)
    }

    var url: URL {
        var url = URL(string: "shiori://widget/")!.appending(path: destination.rawValue)
        if let item { url.append(queryItems: [URLQueryItem(name: "id", value: item)]) }
        return url
    }
}

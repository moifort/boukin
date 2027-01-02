import Foundation

/// The order the reader gave the player's "À suivre", kept on the iPhone so it
/// holds offline and across launches while an order waits to reach the server
/// (`orderListening`), which stores the same order for both in-progress and
/// to-read books.
struct ListeningQueueOrder {
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    private static let savedKey = "listening.queue.order"
    private static let pendingKey = "listening.queue.pendingBookIDs"

    /// The titles as the reader last ordered them, by ASIN.
    var saved: [String] { defaults.stringArray(forKey: Self.savedKey) ?? [] }

    /// The queue as dragged, by book, while the server has not taken it.
    var pending: [String]? { defaults.stringArray(forKey: Self.pendingKey) }

    /// The queue as the reader dragged it.
    func save(_ entries: [ListeningQueueEntry]) {
        defaults.set(entries.map(\.id), forKey: Self.savedKey)
    }

    /// A title played next: first, before every other.
    func putFirst(_ asin: String) {
        defaults.set([asin] + saved.filter { $0 != asin }, forKey: Self.savedKey)
    }

    func setPending(_ bookIDs: [String]?) {
        defaults.set(bookIDs, forKey: Self.pendingKey)
    }

    /// The queue the server answered, in the reader's order: the titles they
    /// ordered first, in that exact order, then any title not yet ordered in
    /// the server's order — never reshuffled by status.
    func applied(to entries: [ListeningQueueEntry]) -> [ListeningQueueEntry] {
        Self.ordered(entries, by: saved)
    }

    static func ordered(_ entries: [ListeningQueueEntry], by saved: [String]) -> [ListeningQueueEntry] {
        guard !saved.isEmpty else { return entries }
        let rank = Dictionary(saved.enumerated().map { ($1, $0) }, uniquingKeysWith: { first, _ in first })
        let known = entries.filter { rank[$0.id] != nil }.sorted { rank[$0.id]! < rank[$1.id]! }
        let new = entries.filter { rank[$0.id] == nil }
        return known + new
    }
}

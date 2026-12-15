import Foundation

/// The order the reader gave the player's "À suivre", kept on the iPhone so it
/// holds across launches and restarts, offline included. The server keeps the
/// order of "En cours" too (`orderListening`); this copy also keeps the pile's
/// part of the list, which the server orders by date, and an order the server
/// has not taken yet, sent again at the next look at the queue.
struct ListeningQueueOrder {
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    private static let savedKey = "listening.queue.order"
    private static let pendingKey = "listening.queue.pendingBookIDs"

    /// The titles as the reader last ordered them, by ASIN.
    var saved: [String] { defaults.stringArray(forKey: Self.savedKey) ?? [] }

    /// "En cours" as dragged, by book, while the server has not taken it.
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
    /// ordered where they put them; a title under way they never ordered —
    /// taken up since — first, as the server puts it; one of the pile they
    /// never ordered last.
    func applied(to entries: [ListeningQueueEntry]) -> [ListeningQueueEntry] {
        Self.ordered(entries, by: saved)
    }

    static func ordered(_ entries: [ListeningQueueEntry], by saved: [String]) -> [ListeningQueueEntry] {
        guard !saved.isEmpty else { return entries }
        let rank = Dictionary(saved.enumerated().map { ($1, $0) }, uniquingKeysWith: { first, _ in first })
        let known = entries.filter { rank[$0.id] != nil }.sorted { rank[$0.id]! < rank[$1.id]! }
        let new = entries.filter { rank[$0.id] == nil }
        return new.filter { $0.isUnderWay } + known + new.filter { !$0.isUnderWay }
    }

    /// The books to send as "En cours": the queue down to its last title under
    /// way, so a title of the pile dragged among them is taken up, and the
    /// pile after them stays the pile.
    static func readingPart(of entries: [ListeningQueueEntry]) -> [ListeningQueueEntry] {
        guard let last = entries.lastIndex(where: { $0.isUnderWay }) else { return [] }
        return Array(entries[...last])
    }
}

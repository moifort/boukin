import SwiftUI

/// A book on its way onto the wishlist: awaited from a scan's review, while
/// the server looks its edition up on the web.
struct WishlistArrival: Identifiable, Equatable, Sendable {
    enum State: Equatable, Sendable {
        case searching
        /// The request did not go through: a tap sends it again.
        case failed
        /// On the list: a tap opens it, until the cover leaves.
        case added(AwaitedEdition)

        var isAdded: Bool { if case .added = self { true } else { false } }
    }

    let draft: BookDraft
    let format: ReleaseFormat
    /// What is drawn until the server answers: the scanned cover.
    let edition: AwaitedEdition
    var state: State
    /// The scan's own when one sent it: its page shrinks into this very cover.
    let id: String

    /// Whether a swipe takes the cover away: not while the request is out.
    var isDismissable: Bool { state != .searching }

    init(draft: BookDraft, format: ReleaseFormat, scan: String? = nil, state: State = .searching) {
        self.draft = draft
        self.format = format
        self.state = state
        let edition = AwaitedEdition.pending(format: format, of: draft)
        self.edition = edition
        id = scan ?? edition.id
    }

    /// The same book asked for in the same format: a second tap while the
    /// scan slides away, or the cover scanned again.
    func isSame(as other: WishlistArrival) -> Bool {
        format == other.format && draft.title == other.draft.title
            && draft.authors == other.draft.authors && draft.series?.volume == other.draft.series?.volume
    }

    static func == (lhs: WishlistArrival, rhs: WishlistArrival) -> Bool {
        lhs.id == rhs.id && lhs.state == rhs.state
    }
}

/// The books awaited from a scan, from the moment it closes until the
/// wishlist holds them. The lookup may take fifteen seconds, and without them
/// nothing said a book was coming, nor that it never came. Owned by the
/// signed-in root: any tab shows them, and the next account never sees the
/// last one's.
@MainActor
@Observable
final class WishlistArrivals {
    typealias Hold = @Sendable () async -> Void
    typealias Await = @Sendable (BookDraft, ReleaseFormat) async throws -> AwaitedEdition

    init(
        hold: @escaping Hold = { try? await Task.sleep(for: .seconds(6)) },
        await request: @escaping Await = { try await AwaitedAPI.awaitScanned($0, format: $1, origin: .scan) }
    ) {
        self.hold = hold
        self.request = request
    }

    private let request: Await
    /// How long one that made it stays, to be read and tapped.
    private let hold: Hold
    private var isHolding = false

    /// The first is drawn in front: those just added, each in its turn, then
    /// the latest asked for.
    private(set) var items: [WishlistArrival] = []
    /// Why one sent again failed once more, said in an alert.
    var retryError: String?

    func add(_ draft: BookDraft, format: ReleaseFormat, from scan: String? = nil, onShown: () -> Void = {}) async {
        let arrival = WishlistArrival(draft: draft, format: format, scan: scan)
        if let known = items.first(where: { $0.isSame(as: arrival) }) {
            onShown()
            return await retry(known.id)
        }
        withAnimation(.smooth) { items.insert(arrival, at: landedCount) }
        onShown()
        await send(arrival) { _ in }
    }

    func retry(_ id: WishlistArrival.ID) async {
        guard let arrival = items.first(where: { $0.id == id }), arrival.state == .failed else { return }
        retryError = nil
        mark(id, .searching)
        await send(arrival) { self.retryError = $0 }
    }

    /// Swiped away: a failed one is given up, one added is on the list.
    func dismiss(_ id: WishlistArrival.ID) {
        guard items.contains(where: { $0.id == id }) else { return }
        withAnimation(.smooth) { items.removeAll { $0.id == id } }
    }

    private func send(_ arrival: WishlistArrival, onFailure: (String) -> Void) async {
        do {
            let edition = try await request(arrival.draft, arrival.format)
            land(arrival.id, as: edition)
            await showLanded()
        } catch {
            let message = reportError(error)
            mark(arrival.id, .failed)
            onFailure(message)
        }
    }

    private var landedCount: Int { items.prefix { $0.state.isAdded }.count }

    /// Brought in front of those still looked up, behind those landed before.
    private func land(_ id: WishlistArrival.ID, as edition: AwaitedEdition) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(.smooth) {
            var arrival = items.remove(at: index)
            arrival.state = .added(edition)
            items.insert(arrival, at: landedCount)
        }
    }

    /// One at a time, so that two landing together are both seen in front.
    private func showLanded() async {
        guard !isHolding else { return }
        isHolding = true
        while let front = items.first, front.state.isAdded {
            await hold()
            dismiss(front.id)
        }
        isHolding = false
    }

    private func mark(_ id: WishlistArrival.ID, _ state: WishlistArrival.State) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(.smooth) { items[index].state = state }
    }
}

#if DEBUG
extension WishlistArrivals {
    /// `-showcase-arrival searching|added|failed`: a cover held in that state.
    static var showcase: WishlistArrivals {
        let arrivals = WishlistArrivals()
        guard let name = UserDefaults.standard.string(forKey: "showcase-arrival") else { return arrivals }
        var draft = BookDraft(title: "Station Eleven", authors: ["Emily St. John Mandel"])
        draft.coverURL = Showcase.cover("station-eleven")
        let state: WishlistArrival.State = switch name {
        case "added": .added(.pending(format: .audiobook, of: draft))
        case "failed": .failed
        default: .searching
        }
        arrivals.items = [WishlistArrival(draft: draft, format: .audiobook, state: state)]
        return arrivals
    }
}
#endif

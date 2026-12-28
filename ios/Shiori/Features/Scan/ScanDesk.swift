import SwiftUI

/// The scans under way: the one open, the reviews put away to walk through the
/// app, and the books that just came out of one. Owned by the signed-in root:
/// their covers float over every tab, and the next account never sees them.
@MainActor
@Observable
final class ScanDesk {
    typealias Hold = @Sendable () async -> Void

    /// What a review put on the shelf or on the wishlist.
    enum Landed: Equatable, Sendable {
        case book(Book)
        case wish(Wish)

        var cover: Book {
            switch self {
            case let .book(book): book
            case let .wish(wish): wish.cover
            }
        }

        /// The page a tap opens.
        var page: LibraryDestination {
            switch self {
            case let .book(book): .book(book)
            case let .wish(wish): .wish(wish)
            }
        }
    }

    struct Landing: Identifiable, Equatable {
        /// The scan's own: its cover ticks in place rather than being swapped.
        let id: ScanSession.ID
        let landed: Landed
    }

    init(hold: @escaping Hold = { try? await Task.sleep(for: .seconds(6)) }) {
        self.hold = hold
    }

    /// How long a book that landed stays, to be read and tapped.
    private let hold: Hold
    private var isHolding = false

    private(set) var open: ScanSession?
    /// The reviews put away, the latest first.
    private(set) var paused: [ScanSession] = []
    /// The books just added, each in its turn.
    private(set) var landings: [Landing] = []

    func begin(_ start: ScanScreen.Start, origin: BookOrigin.Kind? = nil, client: ScanClient = .live) {
        // A photo slow to come down may land over a review taken up meanwhile.
        if let open { putAway(open.id) }
        open = ScanSession(start: start, origin: origin, client: client)
    }

    /// Ends the scan open, that one alone: an answer that comes back after the
    /// reader closed it does not close the scan opened since. Says whether it did.
    @discardableResult
    func close(_ id: ScanSession.ID) -> Bool {
        guard open?.id == id else { return false }
        open = nil
        return true
    }

    /// Puts the review open away as a floating cover. Before the review there
    /// is no book to come back to: the scan ends.
    @discardableResult
    func putAway(_ id: ScanSession.ID) -> Bool {
        guard let session = open, session.id == id else { return false }
        if session.isReviewing {
            session.isPutAway = true
            session.frontedAt = .now
            paused.insert(session, at: 0)
        }
        open = nil
        return true
    }

    /// Takes a review up again where it was left.
    func resume(_ id: ScanSession.ID) {
        guard open == nil, let index = paused.firstIndex(where: { $0.id == id }) else { return }
        let session = paused.remove(at: index)
        session.isPutAway = false
        session.frontedAt = .now
        open = session
    }

    /// Swiped away: a review is given up, a book that landed keeps its place.
    func dismiss(_ id: ScanSession.ID) {
        withAnimation(.smooth) {
            paused.removeAll { $0.id == id }
            landings.removeAll { $0.id == id }
        }
    }

    /// The book of a scan went in: the scan is over, whether its review was
    /// open or put away meanwhile, and its cover says so for a while.
    func land(_ landed: Landed, from id: ScanSession.ID) async {
        guard open?.id == id || paused.contains(where: { $0.id == id }) else { return }
        withAnimation(.smooth) {
            paused.removeAll { $0.id == id }
            landings.append(Landing(id: id, landed: landed))
        }
        close(id)
        await showLandings()
    }

    /// One at a time, so that two landing together are both seen in front.
    private func showLandings() async {
        guard !isHolding else { return }
        isHolding = true
        while let front = landings.first {
            await hold()
            dismiss(front.id)
        }
        isHolding = false
    }
}

#if DEBUG
extension ScanDesk {
    /// `-showcase-review-cover paused|added|wished`: a review put away, or its
    /// book just added, held in that state.
    static var showcase: ScanDesk {
        let desk = ScanDesk()
        guard let name = UserDefaults.standard.string(forKey: "showcase-review-cover") else { return desk }
        let draft = ReviewShowcase.scanned
        let session = ScanSession(start: .title(draft.title), client: ReviewShowcase.client)
        session.hasBegun = true
        session.viewModel.review(draft, sagaVolumes: ReviewShowcase.volumes)
        switch name {
        case "added": desk.landings = [Landing(id: session.id, landed: .book(draft.asReviewedBook))]
        case "wished": desk.landings = [Landing(id: session.id, landed: .wish(ReviewShowcase.wish))]
        default: desk.paused = [session]
        }
        return desk
    }
}
#endif

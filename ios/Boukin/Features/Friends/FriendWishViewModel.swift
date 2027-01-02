import SwiftUI

/// A book on a friend's wishlist, on its own page: its description, asked for
/// when it opens — the shared one, already paid when the friend opened it —
/// and what the reader makes of it: on their pile, read already, or on their
/// own wishlist. The friend's list is never theirs to change.
@MainActor
@Observable
final class FriendWishViewModel {
    init(wish: Wish, friendId: String, friendName: String, client: DiscoverClient) {
        self.wish = wish
        self.friendName = friendName
        self.client = client
        let item = ReleaseItem.friendWish(friendId: friendId, id: wish.id)
        saga = ReleaseSaga(sagaVolumes: client.sagaVolumes, cataloguedSagaVolumes: client.cataloguedSagaVolumes)
        describer = ReleaseDescriber(release: wish.release) { try await client.describe(item) }
    }

    let wish: Wish
    let friendName: String
    private let client: DiscoverClient
    private let describer: ReleaseDescriber

    /// The wish as the friend's list drew it, then as the server described it.
    var shown: Book { describer.release.book(id: "wish-\(wish.id)") }
    var store: UnownedBookStore? { describer.release.store }
    var isDescribing: Bool { describer.isDescribing }
    /// The release the page shows: its cover is picked for every reader.
    var releaseKey: String { describer.release.key }

    /// The cover picked for it, drawn at once.
    func drawCover(_ url: URL) { describer.drawCover(url) }

    func describe() async { await describer.describe() }

    /// Its saga's row, read once the server names the saga.
    let saga: ReleaseSaga
    /// The saga the server names on it, which its description may only
    /// bring: the row is read again when it changes.
    var namedSeriesId: String? { describer.release.series?.id }

    func loadSaga() async { await saga.load(shown: shown) }

    /// What the "+" made of it, said in its capsule.
    private(set) var taken: TakenState?
    /// On the reader's own wishlist, from "Envie".
    private(set) var isWished = false
    /// Bumped on each refusal: the hero's buttons shake.
    private(set) var refusals = 0
    /// Why an action failed, for the alert; nil once read.
    var actionError: String?
    /// The book put on the shelf and the wish made here, which a second tap
    /// takes back.
    private var bookAdded: String?
    private var wishId: String?
    /// The edition awaited from here, which its capsule pressed again gives up.
    private var awaitedId: String?
    /// The story told known from here, by the key that forgets it.
    private var knownKey: String?

    /// The book as it lands on the reader's side: what the page showed of it,
    /// recommended by the friend whose list it came from.
    private func draft(status: ReadingStatus, format: BookFormat) -> BookDraft {
        var draft = wish.draft(status: status).filled(from: shown).carried(to: format)
        draft.origin = BookOrigin(.friend, friendName: friendName)
        return draft
    }

    /// "+": on the pile or among the books read; "Liste d'envies" wishes it.
    /// In the format of the menu's section, kept from friends when `hidden`.
    func add(_ addition: UnownedBookAddition, _ format: BookFormat, hidden: Bool) async {
        if addition == .wishlist {
            await addWish(in: format)
            return
        }
        let isAudio = format == .audiobook
        do {
            var draft = draft(status: addition == .read ? .read : .toRead, format: format)
            draft.hidden = hidden
            bookAdded = try await client.addSuggestion(draft)
            withAnimation(.snappy) { taken = addition == .read ? .read(isAudio: isAudio) : .toRead(isAudio: isAudio) }
        } catch {
            refused(error)
        }
    }

    /// Awaits the book's edition in the app's language, in a format.
    func awaitEdition(_ format: ReleaseFormat) async {
        do {
            awaitedId = try await client.awaitEdition(draft(status: .toRead, format: wish.draft(status: .toRead).format), format, .friend).id
            withAnimation(.snappy) { taken = .awaited(format) }
        } catch {
            refused(error)
        }
    }

    /// The story known already, read or seen on screen: no book of it kept.
    func know(_ known: KnownAs) async {
        do {
            knownKey = try await client.tellKnown(KnownStory(shown, originalTitle: describer.release.originalTitle), known)
            withAnimation(.snappy) { taken = .known(known.how) }
        } catch {
            refused(error)
        }
    }

    /// The capsule pressed again: the book leaves the shelf, the edition is
    /// no longer awaited, or the story may be offered again.
    func undoAdd() async {
        do {
            if let awaitedId { try await client.stopAwaiting(awaitedId) }
            awaitedId = nil
            if let knownKey { try await client.forgetKnown(knownKey) }
            knownKey = nil
            if let bookAdded { try await client.deleteBook(bookAdded) }
            bookAdded = nil
            withAnimation(.snappy) { taken = nil }
        } catch {
            refused(error)
        }
    }

    /// "Ajouter aux envies": onto the reader's own wishlist in a format,
    /// recommended by the friend.
    private func addWish(in format: BookFormat) async {
        guard wishId == nil else { return }
        do {
            wishId = try await client.wish(draft(status: .toRead, format: format), .friend, friendName)
            withAnimation(.snappy) { isWished = true }
        } catch {
            refused(error)
        }
    }

    /// The "Envie" capsule pressed again: off the wishlist; in the friend's
    /// format when nothing is wished yet.
    func toggleWish() async {
        guard let wishId else {
            await addWish(in: wish.draft(status: .toRead).format)
            return
        }
        do {
            try await client.removeWish(wishId)
            self.wishId = nil
            withAnimation(.snappy) { isWished = false }
        } catch {
            refused(error)
        }
    }

    private func refused(_ error: Error) {
        guard !isCancellation(error) else { return }
        refusals += 1
        actionError = reportError(error)
    }
}

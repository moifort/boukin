import SwiftUI

/// A book an author's page offers to discover, on its own page: its
/// description, asked for when it opens — shared by every reader, paid the
/// first time anybody opens it — and what the reader makes of it: on their
/// pile, read already, or on their wishlist.
@MainActor
@Observable
final class AuthorWorkViewModel {
    /// - Parameters:
    ///   - origin: what the book added from here says brought it.
    ///   - wishOrigin: what its wish says brought it.
    init(
        work: AuthorWork, item: ReleaseItem, author: String, client: DiscoverClient,
        origin: BookOrigin.Kind = .author, wishOrigin: Wish.Origin = .author
    ) {
        self.work = work
        self.origin = origin
        self.wishOrigin = wishOrigin
        self.author = work.author ?? author
        self.client = client
        saga = ReleaseSaga(sagaVolumes: client.sagaVolumes, cataloguedSagaVolumes: client.cataloguedSagaVolumes)
        describer = ReleaseDescriber(release: work.release(author: author)) { try await client.describe(item) }
    }

    let work: AuthorWork
    let author: String
    private let origin: BookOrigin.Kind
    private let wishOrigin: Wish.Origin
    private let client: DiscoverClient
    private let describer: ReleaseDescriber

    /// The work as the rail drew it, then as the server described it.
    var shown: Book { describer.release.book(id: "work-\(work.id)") }
    var storeURL: URL? { describer.release.storeURL }
    var isDescribing: Bool { describer.isDescribing }

    func describe() async { await describer.describe() }

    /// Its saga's row, read once the server names the saga.
    let saga: ReleaseSaga
    /// The saga the server names on it, which its description may only
    /// bring: the row is read again when it changes.
    var namedSeriesId: String? { describer.release.series?.id }

    func loadSaga() async { await saga.load(shown: shown) }

    /// What the "+" made of it, said in its capsule.
    private(set) var taken: TakenState?
    /// On the reader's wishlist, from "Liste d'envies".
    private(set) var isWished = false
    /// Bumped on each refusal: the hero's buttons shake.
    private(set) var refusals = 0
    /// Why an action failed, for the alert; nil once read.
    var actionError: String?
    /// The book put on the shelf and the wish made here, which a second tap
    /// takes back.
    private var bookAdded: String?
    private var wishId: String?
    /// Whether something was added from here: the author's page reloads on
    /// the way back, the work then off its rail.
    private(set) var changedLibrary = false

    /// The book as it lands on the reader's side: what the page showed of it,
    /// found on its author's page.
    private func draft(status: ReadingStatus) -> BookDraft {
        var draft = BookDraft(title: shown.title, authors: [author], format: work.format == .audiobook ? .audiobook : .book)
        draft.language = shown.language ?? work.language
        draft.isbn13 = shown.isbn13
        draft.coverURL = shown.coverURL
        draft.status = status
        // A saga's first volume joins the saga the Series tab and the saga screen know.
        draft.series = shown.series ?? work.series
        draft.origin = BookOrigin(origin)
        return draft.filled(from: shown)
    }

    /// "+": on the pile or among the books read; "Liste d'envies" wishes it.
    func add(_ addition: UnownedBookAddition) async {
        if addition == .wishlist {
            await toggleWish()
            return
        }
        do {
            bookAdded = try await client.addSuggestion(draft(status: addition == .read ? .read : .toRead))
            changedLibrary = true
            withAnimation(.snappy) { taken = addition == .read ? .read(isAudio: false) : .toRead(isAudio: false) }
        } catch {
            refused(error)
        }
    }

    /// The capsule pressed again: the book leaves the shelf.
    func undoAdd() async {
        do {
            if let bookAdded { try await client.deleteBook(bookAdded) }
            bookAdded = nil
            withAnimation(.snappy) { taken = nil }
        } catch {
            refused(error)
        }
    }

    /// "Liste d'envies": onto the reader's wishlist, or off it again.
    func toggleWish() async {
        do {
            if let wishId {
                try await client.removeWish(wishId)
                self.wishId = nil
                withAnimation(.snappy) { isWished = false }
            } else {
                wishId = try await client.wish(draft(status: .toRead), wishOrigin, author)
                withAnimation(.snappy) { isWished = true }
            }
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

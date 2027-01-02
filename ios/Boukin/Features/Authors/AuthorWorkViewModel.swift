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
        describer = ReleaseDescriber(release: work.release(author: author).naming(whoseList: item)) { try await client.describe(item) }
    }

    let work: AuthorWork
    let author: String
    private let origin: BookOrigin.Kind
    private let wishOrigin: Wish.Origin
    private let client: DiscoverClient
    private let describer: ReleaseDescriber

    /// The work as the rail drew it, then as the server described it.
    var shown: Book {
        var book = describer.release.book(id: "work-\(work.id)")
        if book.format == .book, let drawn = work.drawnFormat { book.format = drawn }
        return book
    }
    var store: UnownedBookStore? { describer.release.store }
    /// The day of a work announced or just out; nil for one out for long.
    var releaseDate: String? { describer.release.date }
    /// Whether it is still to come: its store takes a preorder.
    var isUpcoming: Bool {
        let release = describer.release
        return release.state == .announced && release.date.map { ReleaseDateText.isUpcoming($0) } ?? true
    }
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
    /// The edition awaited from here, which its capsule pressed again gives up.
    private var awaitedId: String?
    /// The story told known from here, by the key that forgets it.
    private var knownKey: String?
    /// Whether something was added from here: the author's page reloads on
    /// the way back, the work then off its rail.
    private(set) var changedLibrary = false

    /// Everyone who wrote it, as its hero names them.
    private var authors: [String] {
        let named = shown.authors.filter { !$0.isEmpty }
        return named.isEmpty && !author.isEmpty ? [author] : named
    }

    /// The book as it lands on the reader's side: what the page showed of it,
    /// found on its author's page.
    private func draft(status: ReadingStatus, format: BookFormat) -> BookDraft {
        var draft = BookDraft(title: shown.title, authors: authors, format: format)
        draft.media = format == .audiobook ? [] : [.print]
        draft.language = shown.language ?? work.language
        draft.isbn13 = shown.isbn13
        draft.coverURL = shown.coverURL
        draft.status = status
        // A saga's first volume joins the saga the Series tab and the saga screen know.
        draft.series = shown.series ?? work.series
        draft.origin = BookOrigin(origin)
        return draft.filled(from: shown)
    }

    /// "+": on the pile or among the books read, in the format of the menu's
    /// section, kept from friends when `hidden`; "Ajouter aux envies" wishes
    /// it in that format.
    func add(_ addition: UnownedBookAddition, _ format: BookFormat, hidden: Bool) async {
        if addition == .wishlist {
            await wish(in: format)
            return
        }
        let isAudio = format == .audiobook
        do {
            var draft = draft(status: addition == .read ? .read : .toRead, format: format)
            draft.hidden = hidden
            bookAdded = try await client.addSuggestion(draft)
            changedLibrary = true
            withAnimation(.snappy) { taken = addition == .read ? .read(isAudio: isAudio) : .toRead(isAudio: isAudio) }
        } catch {
            refused(error)
        }
    }

    /// Awaits the book's edition in the app's language, in a format.
    func awaitEdition(_ format: ReleaseFormat) async {
        do {
            awaitedId = try await client.awaitEdition(draft(status: .toRead, format: ownFormat), format, wishOrigin).id
            withAnimation(.snappy) { taken = .awaited(format) }
        } catch {
            refused(error)
        }
    }

    /// The story known already, read or seen on screen: no book of it kept.
    func know(_ known: KnownAs) async {
        do {
            let series = shown.series ?? work.series
            let story = KnownStory(
                title: shown.title, originalTitle: describer.release.originalTitle, authors: authors,
                seriesName: series?.name, volume: series?.volume
            )
            knownKey = try await client.tellKnown(story, known)
            changedLibrary = true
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

    /// The book's own format, as the page shows it.
    private var ownFormat: BookFormat { work.format == .audiobook ? .audiobook : shown.format }

    /// "Ajouter aux envies": onto the reader's wishlist in a format.
    private func wish(in format: BookFormat) async {
        guard wishId == nil else { return }
        do {
            wishId = try await client.wish(draft(status: .toRead, format: format), wishOrigin, author)
            withAnimation(.snappy) { isWished = true }
        } catch {
            refused(error)
        }
    }

    /// The "Envie" capsule pressed again: off the wishlist; in the book's
    /// own format when nothing is wished yet.
    func toggleWish() async {
        guard let wishId else {
            await wish(in: ownFormat)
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

private extension Release {
    /// The work with the key of whose list offers it, known before the server
    /// describes it: its author's, or its narrator's.
    func naming(whoseList item: ReleaseItem) -> Release {
        var release = self
        switch item {
        case let .authorWork(authorKey, _, _) where authorKeys == nil: release.authorKeys = [authorKey]
        case let .narratorWork(narratorKey, _) where narratorKeys == nil && narrators.count == 1:
            release.narratorKeys = [narratorKey]
        default: break
        }
        return release
    }
}

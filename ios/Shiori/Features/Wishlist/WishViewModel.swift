import SwiftUI

/// A book wished for, on its own page: its description, asked for when it
/// opens, and what the reader makes of it — on the pile, read already, or
/// off the list.
@MainActor
@Observable
final class WishViewModel {
    init(wish: Wish, client: WishlistClient, discover: DiscoverClient) {
        self.wish = wish
        self.client = client
        let item = ReleaseItem.wish(id: wish.id)
        saga = ReleaseSaga(sagaVolumes: discover.sagaVolumes, cataloguedSagaVolumes: discover.cataloguedSagaVolumes)
        describer = ReleaseDescriber(release: wish.release) { try await discover.describe(item) }
    }

    /// Replaced once the reader says who recommended it.
    private(set) var wish: Wish
    private let client: WishlistClient
    private let describer: ReleaseDescriber

    /// The wish as the list drew it, then as the server described it.
    var shown: Book { describer.release.book(id: "wish-\(wish.id)") }
    var store: UnownedBookStore? { describer.release.store }
    var isDescribing: Bool { describer.isDescribing }
    /// The release the page shows: its cover is picked for every reader.
    var releaseKey: String { describer.release.key }

    /// The cover picked for it, drawn at once.
    func drawCover(_ url: URL) { describer.drawCover(url) }

    /// Why an action failed, for the alert; nil once read.
    var actionError: String?

    func describe() async { await describer.describe() }

    /// Its saga's row, read once the server names the saga.
    let saga: ReleaseSaga
    /// The saga the server names on it, which its description may only
    /// bring: the row is read again when it changes.
    var namedSeriesId: String? { describer.release.series?.id }

    func loadSaga() async { await saga.load(shown: shown) }

    /// Onto the shelf, kept from friends when `hidden`: the wish then goes
    /// on its own. Says whether it went.
    func add(status: ReadingStatus, hidden: Bool) async -> Bool {
        await act {
            var draft = self.wish.draft(status: status)
            draft.hidden = hidden
            try await self.client.addBook(draft)
        }
    }

    /// The story known already, read or seen on screen: no book of it kept,
    /// and nothing left to wish for. Says whether it went.
    func know(_ known: KnownAs) async -> Bool {
        let story = KnownStory(shown, originalTitle: describer.release.originalTitle)
        return await act { _ = try await self.client.tellKnown(story, known) }
    }

    /// Off the list. Says whether it went.
    func remove() async -> Bool {
        await act { try await self.client.remove(self.wish.id) }
    }

    /// Records who recommended it; nil forgets them. Answers nil once saved,
    /// or what the sheet, which stays open, says of the failure. The rest of
    /// the page stays as drawn.
    func setRecommendation(_ recommendation: BookRecommendation?) async -> String? {
        do {
            let updated = try await client.setRecommendation(wish.id, recommendation)
            withAnimation(.smooth) {
                wish.recommendation = updated.recommendation
                wish.originLabel = updated.originLabel
            }
            return nil
        } catch {
            return reportError(error)
        }
    }

    private func act(_ work: @escaping () async throws -> Void) async -> Bool {
        do {
            // The pile and the list read it again on the notice the call posts.
            try await work()
            return true
        } catch {
            guard !isCancellation(error) else { return false }
            actionError = reportError(error)
            return false
        }
    }
}

extension Wish {
    /// The release its page starts from: what the list knew of it, out, to
    /// be described.
    var release: Release {
        Release(
            key: "wish-\(id)",
            title: title,
            authors: authors,
            releaseFormat: format == .audiobook ? .audiobook : .book,
            format: format,
            language: language,
            state: .available,
            watched: false,
            isbn13: isbn13,
            coverURL: coverURL
        )
    }

    /// Where it came from, under its author, as its cover is labelled. Nil
    /// when someone recommended it: their bubble under "Commentaires" says so.
    var originLine: String? {
        recommendedBy == nil ? originCaption : nil
    }
}

import SwiftUI

/// An awaited edition's page: its description, asked for when it opens, and
/// the saga of the reader's copy it is awaited of.
@MainActor
@Observable
final class AwaitedEditionViewModel {
    init(edition: AwaitedEdition, client: DiscoverClient) {
        self.edition = edition
        self.client = client
        let item = ReleaseItem.awaitedEdition(id: edition.id)
        saga = ReleaseSaga(sagaVolumes: client.sagaVolumes, cataloguedSagaVolumes: client.cataloguedSagaVolumes)
        describer = ReleaseDescriber(release: edition.release) { try await client.describe(item) }
    }

    /// Its recommendation is replaced once the reader says who gave it.
    private(set) var edition: AwaitedEdition
    private let client: DiscoverClient
    private let describer: ReleaseDescriber

    /// The saga of the reader's copy, else the saga the server names on the
    /// edition: its row, this edition or the copy ringed in it.
    let saga: ReleaseSaga
    /// The reader's copy, read once for its saga's row.
    private var copy: Book?

    /// The edition as its list drew it, then as the server described it, in
    /// the saga of the row.
    var shown: Book {
        var book = describer.release.book(id: "awaited-\(edition.id)")
        if let series = saga.series { book.series = series }
        return book
    }
    /// The saga the server names on the edition, which its description may
    /// only bring: its row is read again when it changes.
    var namedSeriesId: String? { describer.release.series?.id }
    /// Where it is ordered, which its description may only bring.
    var store: UnownedBookStore? { describer.release.store }
    var storeAnswer: StoreAnswer { describer.storeAnswer }
    var isDescribing: Bool { describer.isDescribing }
    /// The release the page shows: its cover is picked for every reader.
    var releaseKey: String { describer.release.key }

    /// The cover picked for it, drawn at once.
    func drawCover(_ url: URL) { describer.drawCover(url) }

    private(set) var added = false
    /// What the "+" made of the edition, said in its capsule.
    private(set) var taken: TakenState?
    /// On the wishlist, from "Envies".
    private(set) var isWished = false
    /// Bumped on each refusal: the hero's buttons shake.
    private(set) var refusals = 0
    /// The book put on the shelf and the wish made here, which a second tap
    /// takes back.
    private var bookAdded: String?
    private var wishId: String?
    /// Why adding it or giving it up failed, for the alert; nil once read.
    var actionError: String?

    func describe() async { await describer.describe() }

    /// The reader's copy, then its saga's row off the catalogue already
    /// built; the saga named on the edition when no copy is on the reader's
    /// shelf — one awaited from a scan, or at a friend's. Nothing when neither
    /// can be read, the page whole without it.
    func loadSaga() async {
        if copy == nil, let bookId = edition.bookId { copy = try? await client.book(bookId) }
        await saga.load(shown: describer.release.book(id: "awaited-\(edition.id)"), copy: copy)
    }

    /// Onto the pile, as the page shows it, filed in the saga of the reader's
    /// copy. Once held, the edition is no longer awaited: the server lets the
    /// wait go on the next reading of the list.
    /// No longer awaited, given up from the page itself. Says whether it went;
    /// a failure is said in the alert.
    func stopAwaiting() async -> Bool {
        do {
            try await client.stopAwaiting(edition.id)
            return true
        } catch {
            guard !isCancellation(error) else { return false }
            refusals += 1
            actionError = reportError(error)
            return false
        }
    }

    /// The story known already, read or seen on screen: no book of it kept.
    /// Says whether the server took it; its wait is then given up.
    func know(_ known: KnownAs) async -> Bool {
        do {
            _ = try await client.tellKnown(KnownStory(shown, originalTitle: edition.originalTitle), known)
            return true
        } catch {
            guard !isCancellation(error) else { return false }
            refusals += 1
            actionError = reportError(error)
            return false
        }
    }

    /// Onto the pile as shown, or read already; kept from friends from its
    /// first write when `hidden`.
    func add(_ addition: UnownedBookAddition = .pile, hidden: Bool = false) async {
        if addition == .wishlist {
            await toggleWish()
            return
        }
        do {
            var draft = edition.draft(from: shown)
            if addition == .read { draft.status = .read }
            draft.hidden = hidden
            bookAdded = try await client.addSuggestion(draft)
            let isAudio = edition.format == .audiobook
            taken = addition == .read ? .read(isAudio: isAudio) : .toRead(isAudio: isAudio)
            added = true
        } catch {
            refusals += 1
            actionError = reportError(error)
        }
    }

    /// Records who recommended it; nil forgets them. Answers nil once saved,
    /// or what the sheet, which stays open, says of the failure. The rest of
    /// the page stays as described.
    func setRecommendation(_ recommendation: BookRecommendation?) async -> String? {
        do {
            let updated = try await client.setRecommendation(edition.id, recommendation)
            withAnimation(.smooth) {
                edition.recommendation = updated.recommendation
                edition.recommendedBy = updated.recommendedBy
            }
            return nil
        } catch {
            return reportError(error)
        }
    }

    /// The capsule pressed again: the edition leaves the shelf.
    func undoAdd() async {
        do {
            if let bookAdded { try await client.deleteBook(bookAdded) }
            bookAdded = nil
            taken = nil
            added = false
        } catch {
            refusals += 1
            actionError = reportError(error)
        }
    }

    /// "Envies": onto the wishlist, or off it again.
    func toggleWish() async {
        do {
            if let wishId {
                try await client.removeWish(wishId)
                self.wishId = nil
                isWished = false
            } else {
                wishId = try await client.wish(edition.draft(from: shown), .discovery, nil)
                isWished = true
            }
        } catch {
            refusals += 1
            actionError = reportError(error)
        }
    }
}

import Foundation
import SwiftUI

/// A friend's book: the book itself, whether Audible sells it, what may be
/// awaited of it in the app's language, and what the reader took of it.
@MainActor
@Observable
final class FriendBookViewModel {
    let friendId: String
    let bookId: String

    private(set) var entry: FriendBook? {
        // Whatever the server answers is the whole book.
        didSet { isPartial = false }
    }
    /// The page opened on the cover that was tapped, as the friend's shelf
    /// lists it, while the book itself is on its way: its hero stands, and
    /// nothing that depends on the rest is offered yet.
    private(set) var isPartial = false
    private(set) var isLoading = true
    private(set) var errorMessage: String?
    /// What the reader just did with it from the "+" in the corner.
    private(set) var added: CopiedStatus?
    /// Put on the reader's wishlist from the hero's menu.
    private(set) var wished = false
    /// The wish made here, which "Envies" tapped again takes back.
    private var wishId: String?
    /// How the story was told known from the hero's menu, no book of it kept.
    private(set) var known: WayKnown?
    /// The key that forgets it, which its capsule pressed takes back.
    private var knownKey: String?
    /// Taken back before the server answered, it is once it has.
    private let writes = WriteQueue()
    /// Whether Audible sells the book, for a printed one: until it answers,
    /// and when it cannot, the reader may still take it heard — save a drawn
    /// story, taken heard only once Audible is known to sell it.
    private(set) var audio: AudioAvailability?
    /// What the page offers to await in the app's language, and what the
    /// reader awaits already.
    private(set) var offer = EditionOffer()
    /// What the friends said of the story, the reader's own note among
    /// them, for the conversation at the foot of the page.
    private(set) var opinions = FriendOpinions()
    /// The book's saga in reading order for its series row: every volume of
    /// its catalogue, the friend's in place of theirs. Empty until it comes,
    /// and the row then holds the book alone.
    private(set) var sagaVolumes: [SeriesStripItem] = []
    /// The reader's own volumes of the saga.
    private var mySagaVolumes: [Book] = []
    /// A write that failed, said in an alert.
    var addFailed: String?

    private let client: FriendsClient
    /// The awaits sent and not answered yet, by format: the page already shows
    /// them, so giving one up waits for the server's id.
    private var awaiting: [ReleaseFormat: Task<AwaitedEdition?, Never>] = [:]

    /// What the page showed last, one file per friend and book. Nil in
    /// tests, which must neither read nor leave a snapshot.
    private let cache: SnapshotCache<FriendBook>?

    /// - Parameter caching: off in tests, which must neither read nor leave a
    ///   snapshot on disk.
    ///   - seed: the friend's book as the list that opened the page holds it.
    init(friendId: String, bookId: String, seed: Book? = nil, client: FriendsClient, caching: Bool = true) {
        self.friendId = friendId
        self.bookId = bookId
        self.client = client
        cache = caching ? SnapshotCache("friend-book-\(friendId)-\(bookId)", version: 2) : nil
        if let snapshot = cache?.read() {
            entry = snapshot
        } else if let seed, seed.id == bookId, !seed.authors.isEmpty {
            entry = FriendBook(book: seed, inLibrary: false)
            isPartial = true
        }
    }

    /// Over the snapshot already on screen, the answer slides into place and a
    /// failure says nothing: the page stays as it was.
    func load() async {
        isLoading = true
        errorMessage = nil
        do {
            let fetched = try await client.book(friendId, bookId)
            withAnimation(entry == nil ? nil : .smooth) { entry = fetched }
            if let fetched, let cache { Task.detached { cache.write(fetched) } }
            if fetched == nil { cache?.forget() }
        } catch {
            if entry == nil || isPartial {
                entry = nil
                errorMessage = reportError(error)
            } else {
                _ = reportError(error)
            }
        }
        isLoading = false
    }

    /// After the book, never blocking it: the friend's other volumes of its
    /// saga, heard or read as this one is. A failure leaves the book alone on
    /// its row.
    func loadSagaVolumes() async {
        guard let book = entry?.book, let series = book.series else { return }
        do {
            let shelf = try await client.sagaVolumes(friendId, series.id)
            mySagaVolumes = shelf.mine
            let fetched = Self.sagaRow(of: book, in: shelf)
            guard fetched != sagaVolumes else { return }
            withAnimation(.smooth) { sagaVolumes = fetched }
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
        }
    }

    /// Where a volume the friend lacks leads: the reader's own copy when they
    /// hold it, else its page.
    func destination(ofLacking volume: DiscoveredVolume) -> FriendLackingVolume? {
        guard var book = entry?.book, let series = book.series else { return nil }
        if let copy = mySagaVolumes.copy(of: volume, heard: book.format == .audiobook) {
            return .mine(copy)
        }
        book.language = series.editionLanguage ?? book.language
        return .unowned(DiscoveryVolume(
            saga: SagaDiscovery(holding: book, in: series, ownedCount: mySagaVolumes.count),
            volume: volume
        ))
    }

    /// The volumes a book's series row holds: the friend's, heard or read as
    /// the book is, since a saga held both ways is two sagas; empty when the
    /// book is not among them, and the row then holds it alone.
    nonisolated static func railVolumes(of book: Book, among volumes: [Book]) -> [Book] {
        let heard = book.format == .audiobook
        let kept = volumes.filter { ($0.format == .audiobook) == heard }
        return kept.contains { $0.id == book.id } ? kept : []
    }

    /// The series row of a friend's book: the saga's spine with the friend's
    /// volumes in place, as the saga's screen lists it, then those they hold
    /// off it. The book alone stands for theirs when it is not among them.
    nonisolated static func sagaRow(of book: Book, in shelf: FriendSagaShelf) -> [SeriesStripItem] {
        let held = railVolumes(of: book, among: shelf.volumes)
        guard !held.isEmpty || !shelf.spine.isEmpty else { return [] }
        return SeriesStripItem.sagaRow(
            owned: held.isEmpty ? [book] : held,
            spine: shelf.spine,
            currentYear: Calendar.current.component(.year, from: .now),
            language: book.language,
            catalogedAt: shelf.catalogedAt
        )
    }

    func loadAudio() async {
        do {
            audio = try await client.audio(friendId, bookId)
        } catch {
            _ = reportError(error)
        }
    }

    /// After the book: the page draws without them, and a failure leaves
    /// the friend's own words, which the book carries.
    func loadOpinions() async {
        guard let fetched = try? await client.opinions(friendId, bookId) else { return }
        withAnimation(.smooth) { opinions = fetched }
    }

    func loadOffer() async {
        do {
            offer = try await client.offer(friendId, bookId) ?? EditionOffer()
        } catch {
            _ = reportError(error)
        }
    }

    /// Onto the reader's shelf, in the format they take it in, kept from
    /// their own friends when `hidden`. True once it is.
    func add(_ status: CopiedStatus, as format: BookFormat, hidden: Bool) async -> Bool {
        do {
            try await client.addBook(friendId, bookId, status, format, hidden)
            added = status
            return true
        } catch {
            addFailed = reportError(error)
            return false
        }
    }

    /// Puts the book on the reader's wishlist.
    /// "Envies": onto the wish list, or off it again on a second tap. Shown
    /// at once, back if the server refused.
    func wish(_ format: ReleaseFormat = .book) async {
        let wasWished = wished
        wished.toggle()
        do {
            if wasWished {
                if let wishId { try await client.removeWish(wishId) }
                wishId = nil
            } else {
                wishId = try await client.wish(friendId, bookId, format)
            }
        } catch {
            wished = wasWished
            guard !isCancellation(error) else { return }
            addFailed = reportError(error)
        }
    }

    /// The story known already, or nil to take it back. Shown at once, back
    /// if the server refused.
    func know(_ knownAs: KnownAs?) async {
        guard let book = entry?.book else { return }
        let before = known
        known = knownAs?.how
        let sent = writes.send("known", undoes: knownAs == nil) { [self] in
            do {
                if let knownAs {
                    knownKey = try await client.tellKnown(KnownStory(book), knownAs)
                } else {
                    if let knownKey { try await client.forgetKnown(knownKey) }
                    knownKey = nil
                }
                return true
            } catch {
                if !isCancellation(error) { addFailed = reportError(error) }
                return false
            }
        }
        if await writes.isRefused(sent, "known") { known = before }
    }

    /// Awaits the book's edition in the app's language. The page shows it
    /// awaited at once, with no loader: the server looks it up on the web
    /// behind, and its answer replaces the line when it comes.
    func awaitEdition(_ format: ReleaseFormat) {
        guard let book = entry?.book else { return }
        let pending = AwaitedEdition.pending(format: format, of: book)
        offer.awaited.append(pending)
        let (client, friendId, bookId) = (client, friendId, bookId)
        awaiting[format] = Task {
            defer { awaiting[format] = nil }
            do {
                let edition = try await client.awaitEdition(friendId, bookId, format)
                // Unless the reader gave it up meanwhile.
                if let index = offer.awaited.firstIndex(where: { $0.id == pending.id }) {
                    offer.awaited[index] = edition
                }
                return edition
            } catch {
                offer.awaited.removeAll { $0.id == pending.id }
                addFailed = reportError(error)
                return nil
            }
        }
    }

    func stopAwaiting(_ edition: AwaitedEdition) async {
        var edition = edition
        // Given up before the server answered: stopped once it has.
        if let pending = awaiting[edition.format] {
            offer.awaited.removeAll { $0.id == edition.id }
            guard let answered = await pending.value else { return }
            edition = answered
        }
        do {
            try await client.stopAwaiting(edition.id)
            offer.awaited.removeAll { $0.id == edition.id }
        } catch {
            addFailed = reportError(error)
        }
    }
}

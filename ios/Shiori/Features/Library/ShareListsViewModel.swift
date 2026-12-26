import Foundation
import SwiftUI

/// Where the lists a reader shares are read from: the library's pages and
/// the wish list, the same queries their own pages ask, but for the books
/// marked "do not share", left out.
struct ShareListsClient: Sendable {
    /// The lists that hold a book, summed up for their images.
    var lists: @Sendable () async throws -> [ShareListSummary] = { [] }
    var shelf: @Sendable (ShelfQuery, _ limit: Int, _ after: String?) async throws -> LibraryPageResult
    var lovedSeries: @Sendable (ShelvesView) async throws -> [FollowedSeries]
    var wishlist: @Sendable () async throws -> Wishlist
    /// The pictures a list's image is drawn with.
    var artwork: @Sendable (ShareListSummary) async -> ShareArtwork = { await ShareArtwork.of($0) }
}

extension ShareListsClient {
    init(library: LibraryClient, wishlist: WishlistClient) {
        self.init(
            lists: library.shareLists, shelf: library.shelf,
            lovedSeries: library.lovedSeries, wishlist: wishlist.wishlist
        )
    }

    static let live = ShareListsClient(library: .live, wishlist: .live)
}

/// How a list is sent: its image, or its books written one by one.
enum ShareFormat: Hashable, CaseIterable, Sendable {
    case image, message
}

/// What "Partager" tells the reader instead of opening the system's sheet.
enum ShareListNotice: Identifiable, Equatable {
    /// The list holds nothing to send.
    case empty(ShareList)
    /// The list could not be read, or its image drawn.
    case failed

    var id: String {
        switch self {
        case let .empty(list): "empty-\(list.rawValue)"
        case .failed: "failed"
        }
    }
}

/// An image or a message on its way to the system's share sheet.
struct SharedList: Identifiable {
    enum Content {
        /// The poster, and the list it shows.
        case image(UIImage, ShareList)
        case message(String)
    }

    let id = UUID()
    let content: Content
}

/// The share sheet's lists. Their sums come with the page that opened it, or
/// are read here; their images are drawn on the phone. A message is read only
/// once shown or sent, then kept while the sheet is open. What each costs the
/// server: "Idées cadeaux" the wish list, as its page; "Coups de cœur" one
/// scan of the library and the saga opinions, as its page; "Lus ces 12
/// derniers mois" the books read, newest first, a page of 200 at a time,
/// stopped at the first one older than a year.
@MainActor
@Observable
final class ShareListsViewModel {
    init(
        opening: ShareList,
        lists: [ShareListSummary]? = nil,
        format: ShareFormat = .image,
        client: ShareListsClient,
        now: @escaping @Sendable () -> Date = { .now }
    ) {
        self.opening = opening
        selected = opening
        self.lists = lists
        self.format = format
        self.client = client
        self.now = now
    }

    private let opening: ShareList
    private let client: ShareListsClient
    private let now: @Sendable () -> Date

    /// Nil until they are read. Empty when the list asked for holds nothing.
    private(set) var lists: [ShareListSummary]?
    /// Why the lists could not be read, over a sheet with nothing yet.
    private(set) var errorMessage: String?
    /// The list in front, which "Partager" sends.
    var selected: ShareList
    var format: ShareFormat
    /// What each image is drawn with, once there.
    private(set) var artworks: [ShareList: ShareArtwork] = [:]
    private(set) var messages: [ShareList: ShareMessage] = [:]
    /// The messages that could not be read, until they are asked again.
    private(set) var unreadable: Set<ShareList> = []

    /// Said in an alert when the list cannot be sent.
    var notice: ShareListNotice?
    /// What is handed to the system's share sheet.
    var shared: SharedList?

    /// One read per message at a time: the card shown and the button share it.
    private var reading: [ShareList: Task<ShareMessage, Error>] = [:]
    /// One load of an image's pictures: the card and the button share it.
    private var drawing: [ShareList: Task<ShareArtwork, Never>] = [:]

    /// What the sheet opens on, and what "Réessayer" asks again.
    func load() async {
        await loadLists()
        await loadArtworks()
    }

    /// The lists, when the page that opened the sheet did not hold them. The
    /// one asked for being empty, no other is offered in its place.
    func loadLists() async {
        guard lists == nil else { return }
        errorMessage = nil
        do {
            let fetched = try await client.lists()
            withAnimation(.smooth) { lists = fetched.contains { $0.list == opening } ? fetched : [] }
        } catch {
            guard !isCancellation(error) else { return }
            errorMessage = reportError(error)
        }
    }

    /// Every image's pictures at once, each drawn as soon as it is there.
    func loadArtworks() async {
        for artwork in (lists ?? []).map(artwork(of:)) { _ = await artwork.value }
    }

    private func artwork(of summary: ShareListSummary) -> Task<ShareArtwork, Never> {
        if let task = drawing[summary.list] { return task }
        let client = client
        let task = Task {
            let artwork = await client.artwork(summary)
            withAnimation(.smooth) { artworks[summary.list] = artwork }
            return artwork
        }
        drawing[summary.list] = task
        return task
    }

    /// The message a card shows. A failure is said on the card, which asks again.
    func loadMessage(of list: ShareList) async {
        do {
            _ = try await message(of: list)
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
            withAnimation(.smooth) { _ = unreadable.insert(list) }
        }
    }

    /// Hands the list in front to the system's sheet, as an image or as a
    /// message, or says why it cannot.
    func share() async {
        let list = selected
        switch format {
        case .image:
            guard let summary = lists?.first(where: { $0.list == list }) else { return }
            if let image = SharePoster.image(summary, artwork: await artwork(of: summary).value) {
                shared = SharedList(content: .image(image, list))
            } else {
                notice = .failed
            }
        case .message:
            do {
                let message = try await message(of: list)
                if message.isEmpty {
                    notice = .empty(list)
                } else {
                    shared = SharedList(content: .message(message.text))
                }
            } catch {
                guard !isCancellation(error) else { return }
                _ = reportError(error)
                notice = .failed
            }
        }
    }

    /// The read outlives the card that asked for it: one swiped away must not
    /// cancel the message the button waits for.
    private func message(of list: ShareList) async throws -> ShareMessage {
        if let message = messages[list] { return message }
        if let task = reading[list] { return try await task.value }
        let task = Task {
            // Cleared by the read itself: one of two waiters would drop the
            // read the next one started.
            defer { reading[list] = nil }
            let message = try await written(list)
            withAnimation(.smooth) {
                messages[list] = message
                unreadable.remove(list)
            }
            return message
        }
        reading[list] = task
        return try await task.value
    }

    private func written(_ list: ShareList) async throws -> ShareMessage {
        let client = client
        switch list {
        case .loved:
            async let sagas = client.lovedSeries(ShelvesView())
            let books = try await pages(of: ShelfQuery(favorite: true, shareable: true))
            return ShareMessage.loved(books: books, series: try await sagas)
        case .readLastYear:
            let since = Calendar.current.date(byAdding: .year, value: -1, to: now()) ?? now()
            let books = try await pages(of: ShelfQuery(status: .read, shareable: true), until: since)
            return ShareMessage.readLastYear(books: books, since: since)
        case .wishlist:
            return ShareMessage.wishlist(try await client.wishlist())
        }
    }

    /// Every page of a shelf, newest first, or only down to `until`.
    private func pages(of query: ShelfQuery, until: Date? = nil) async throws -> [Book] {
        var all: [Book] = []
        var more = true
        while more {
            let page = try await client.shelf(query, 200, all.last?.id)
            all += page.books
            more = page.hasMore && !page.books.isEmpty
            if let until, let last = page.books.last?.shelvedAt, last < until { more = false }
        }
        return all
    }
}

import Foundation
import SwiftUI

/// Where the list a reader shares is read from: the library's pages and the
/// wish list, the same queries their own pages ask, but for the books marked
/// "do not share", left out.
struct ShareListClient: Sendable {
    var shelf: @Sendable (ShelfQuery, _ limit: Int, _ after: String?) async throws -> LibraryPageResult
    var lovedSeries: @Sendable (ShelvesView) async throws -> [FollowedSeries]
    var wishlist: @Sendable () async throws -> Wishlist
}

extension ShareListClient {
    init(library: LibraryClient, wishlist: WishlistClient) {
        self.init(shelf: library.shelf, lovedSeries: library.lovedSeries, wishlist: wishlist.wishlist)
    }

    static let live = ShareListClient(library: .live, wishlist: .live)
}

/// The message of one list, read once when its sheet opens. What it costs the
/// server: "Idées cadeaux" the wish list, as its page; "Coups de cœur" one
/// scan of the library and the saga opinions, as its page; "Lus ces 12
/// derniers mois" the books read, newest first, a page of 200 at a time,
/// stopped at the first one older than a year.
@MainActor
@Observable
final class ShareListViewModel {
    init(list: ShareList, client: ShareListClient, now: @escaping @Sendable () -> Date = { .now }) {
        self.list = list
        self.client = client
        self.now = now
    }

    let list: ShareList
    private let client: ShareListClient
    private let now: @Sendable () -> Date

    /// Nil until it is read.
    private(set) var message: ShareMessage?
    /// The list could not be read. Kept while it is asked again, so the
    /// button that asks stays there to show it.
    private(set) var failed = false

    /// What the sheet opens on, and what "Réessayer" asks again.
    func load() async {
        guard message == nil else { return }
        do {
            let written = try await written()
            withAnimation(.smooth) {
                message = written
                failed = false
            }
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
            withAnimation(.smooth) { failed = true }
        }
    }

    private func written() async throws -> ShareMessage {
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

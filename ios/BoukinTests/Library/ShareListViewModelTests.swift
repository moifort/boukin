import Foundation
import Testing
@testable import Boukin

private struct Unreachable: Error {}

@MainActor
struct ShareListViewModelTests {
    private func client(
        books: [Book] = [], wishlist: Wishlist = Wishlist(), reads: ShareReads = ShareReads()
    ) -> ShareListClient {
        ShareListClient(
            shelf: { query, _, _ in
                await reads.add(shelf: query)
                return LibraryPageResult(books: books, hasMore: false)
            },
            lovedSeries: { _ in
                await reads.add("sagas")
                return []
            },
            wishlist: {
                await reads.add("wishlist")
                return wishlist
            }
        )
    }

    private let now = Date(timeIntervalSince1970: 1_798_000_000)

    private func read(_ id: String, daysAgo: Double) -> Book {
        Book(id: id, title: id, authors: ["Frank Herbert"], status: .read, shelvedAt: now.addingTimeInterval(-daysAgo * 86_400))
    }

    private var dune: Book { read("Dune", daysAgo: 10) }

    @Test func lovedAsksItsHeartedBooksAndSagasLessThoseNotToShare() async {
        let reads = ShareReads()
        let model = ShareListViewModel(list: .loved, client: client(books: [dune], reads: reads))
        await model.load()
        #expect(await reads.shelves == [ShelfQuery(favorite: true, shareable: true)])
        #expect(await reads.all == ["sagas"])
        #expect(model.message?.text.contains("Dune") == true)
    }

    @Test func theYearAsksTheBooksReadLessThoseNotToShare() async {
        let reads = ShareReads()
        let model = ShareListViewModel(list: .readLastYear, client: client(books: [dune], reads: reads), now: { [now] in now })
        await model.load()
        #expect(await reads.shelves == [ShelfQuery(status: .read, shareable: true)])
        #expect(await reads.all.isEmpty)
        #expect(model.message?.text.contains("Dune") == true)
    }

    @Test func theListOpenedIsTheOnlyOneRead() async {
        let reads = ShareReads()
        let model = ShareListViewModel(
            list: .wishlist, client: client(wishlist: Wishlist(wishes: Wish.previews, awaited: []), reads: reads)
        )
        await model.load()
        #expect(model.message?.isEmpty == false)
        #expect(await reads.all == ["wishlist"])
        #expect(await reads.shelves.isEmpty)
    }

    /// Two pages of the year, then one that is all older and never asked.
    @Test func theYearReadsEveryPageDownToTheFirstBookOlderThanIt() async {
        let model = await paged(.readLastYear, pages: [
            nil: [read("Un", daysAgo: 1)],
            "Un": [read("Deux", daysAgo: 200), read("Vieux", daysAgo: 400)],
        ])
        #expect(model.message?.bookCount == 2)
        #expect(model.message?.text.contains("Deux") == true)
        #expect(!model.failed)
    }

    @Test func lovedReadsEveryPageHoweverOld() async {
        let model = await paged(.loved, pages: [
            nil: [read("Un", daysAgo: 1)],
            "Un": [read("Vieux", daysAgo: 4_000)],
            "Vieux": [],
        ])
        #expect(model.message?.bookCount == 2)
        #expect(!model.failed)
    }

    /// A list read page after page, each found by the book before it. A page
    /// not written here fails, so asking one too many shows.
    private func paged(_ list: ShareList, pages: [String?: [Book]]) async -> ShareListViewModel {
        var client = client()
        client.shelf = { _, _, after in
            guard let books = pages[after] else { throw Unreachable() }
            return LibraryPageResult(books: books, hasMore: true)
        }
        let model = ShareListViewModel(list: list, client: client, now: { [now] in now })
        await model.load()
        return model
    }

    @Test func aMessageAlreadyThereIsNotReadAgain() async {
        let reads = ShareReads()
        let model = ShareListViewModel(list: .loved, client: client(books: [dune], reads: reads))
        await model.load()
        await model.load()
        #expect(model.message?.text.contains("Dune") == true)
        #expect(await reads.shelves.count == 1)
    }

    @Test func aListWithNothingToSendIsNotAFailure() async {
        let model = ShareListViewModel(list: .wishlist, client: client())
        await model.load()
        #expect(model.message?.isEmpty == true)
        #expect(!model.failed)
    }

    @Test func aListThatCannotBeReadSaysSoAndMayBeAskedAgain() async {
        let connection = Connection()
        var client = client()
        client.shelf = { [dune] _, _, _ in
            guard await connection.isUp else { throw Unreachable() }
            return LibraryPageResult(books: [dune], hasMore: false)
        }
        let model = ShareListViewModel(list: .loved, client: client)
        await model.load()
        #expect(model.failed)
        #expect(model.message == nil)
        await connection.restore()
        await model.load()
        #expect(!model.failed)
        #expect(model.message?.bookCount == 1)
    }

    @Test func aSheetClosedWhileReadingIsNotAFailure() async {
        var client = client()
        client.wishlist = { throw CancellationError() }
        let model = ShareListViewModel(list: .wishlist, client: client)
        await model.load()
        #expect(!model.failed)
    }
}

private actor Connection {
    private(set) var isUp = false
    func restore() { isUp = true }
}

private actor ShareReads {
    private(set) var all: [String] = []
    private(set) var shelves: [ShelfQuery] = []
    func add(_ read: String) { all.append(read) }
    func add(shelf query: ShelfQuery) { shelves.append(query) }
}

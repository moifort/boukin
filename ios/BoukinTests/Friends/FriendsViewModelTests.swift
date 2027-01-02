import Foundation
import Testing
@testable import Boukin

@MainActor
struct FriendShelfListModelTests {
    private static let books = FriendProfile.preview.favorites + FriendProfile.preview.reading

    /// Two pages of the preview books, cut after the third.
    private static var paged: FriendShelfListModel<FriendBook>.Fetch {
        let books = books
        return { after in
            after == nil ? (Array(books.prefix(3)), true) : (Array(books.dropFirst(3)), false)
        }
    }

    @Test func loadShowsTheFirstPageForItsQuery() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)

        await model.load(query: "all-all", fetch: Self.paged)

        #expect(model.rows.map(\.id) == Self.books.prefix(3).map(\.id))
        #expect(model.hasMore)
        #expect(model.loadedQuery == "all-all")
    }

    @Test func nextPageIsAppendedOnceAfterTheLastRow() async {
        let asked = Calls()
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)

        let books = Self.books
        await model.loadMore { after in
            asked.record(after ?? "nil")
            // The server sends the last row again: it is kept once.
            return ([books[2]] + books.dropFirst(3), false)
        }

        #expect(asked.all == [Self.books[2].id])
        #expect(model.rows.map(\.id) == Self.books.map(\.id))
        #expect(model.hasMore == false)
    }

    @Test func reappearingKeepsThePagesLoaded() async {
        let asked = Calls()
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.loadOnAppear(query: "all-all", fetch: Self.paged)
        await model.loadMore(fetch: Self.paged)

        await model.loadOnAppear(query: "all-all") { after in
            asked.record(after ?? "nil")
            return ([], false)
        }

        #expect(asked.all.isEmpty)
        #expect(model.rows.map(\.id) == Self.books.map(\.id))
    }

    @Test func aReloadKeepsThePagesLoaded() async {
        let asked = Calls()
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)
        await model.loadMore(fetch: Self.paged)

        let picked = URL(string: "https://covers.example/picked.jpg")
        let redrawn = Self.books.map { row in
            var row = row
            row.book.coverURL = picked
            return row
        }
        await model.reload(query: "all-all") { after in
            asked.record(after ?? "nil")
            return after == nil ? (Array(redrawn.prefix(3)), true) : (Array(redrawn.dropFirst(3)), false)
        }

        #expect(asked.all == ["nil", Self.books[2].id])
        #expect(model.rows.map(\.id) == Self.books.map(\.id))
        #expect(model.rows.allSatisfy { $0.book.coverURL == picked })
        #expect(!model.hasMore)
    }

    @Test func aReloadStopsOnAPageThatBringsNothingNew() async {
        let asked = Calls()
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)
        await model.loadMore(fetch: Self.paged)

        let first = Array(Self.books.prefix(3))
        await model.reload(query: "all-all") { after in
            asked.record(after ?? "nil")
            return (first, true)
        }

        #expect(asked.all.count == 2)
        #expect(model.rows.map(\.id) == first.map(\.id))
    }

    @Test func aBookTakenDuringAReloadStaysTaken() async {
        let asked = Calls()
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)
        let id = Self.books[0].id
        let untaken = Self.books.prefix(3).map { row in
            var row = row
            row.inLibrary = false
            return row
        }

        await model.reload(query: "all-all") { _ in
            asked.record("page")
            // Taken while the first answer was on its way: the server says so
            // from the second one on.
            guard asked.all.count == 1 else {
                var rows = untaken
                rows[0].inLibrary = true
                return (rows, true)
            }
            await model.markOwned(id)
            return (untaken, true)
        }

        #expect(asked.all.count == 2)
        #expect(model.rows.first?.inLibrary == true)
    }

    @Test func anotherQueryOnAppearAsksTheServer() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.loadOnAppear(query: "all-all", fetch: Self.paged)
        await model.loadOnAppear(query: "read-all", fetch: Self.paged)
        await model.loadMore(fetch: Self.paged)

        await model.loadOnAppear(query: "all-all", fetch: Self.paged)

        #expect(model.loadedQuery == "all-all")
        #expect(model.rows.count == 3)
    }

    @Test func failedNextPageTurnsIntoARetry() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)

        await model.loadMore { _ in throw Boom() }

        #expect(model.loadMoreFailed)
        #expect(model.rows.count == 3)
    }

    @Test func cancelledLoadSaysNothing() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)

        await model.load(query: "all-all") { _ in throw CancellationError() }

        #expect(model.errorMessage == nil)
        #expect(model.loadedQuery == nil)
    }

    @Test func takenRowSaysItIsTheReaders() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)
        let taken = model.rows[0].id
        #expect(model.rows[0].inLibrary == false)

        await model.take(taken) {}

        #expect(model.rows[0].inLibrary)
        #expect(model.adding.isEmpty)
    }

    @Test func refusedTakeLeavesTheRowAndSaysSo() async {
        let model = FriendShelfListModel<FriendBook>(ownedFlag: \.inLibrary)
        await model.load(query: "all-all", fetch: Self.paged)

        await model.take(model.rows[0].id) { throw Boom() }

        #expect(model.rows[0].inLibrary == false)
        #expect(model.addFailed != nil)
        #expect(model.adding.isEmpty)
    }
}

@MainActor
struct FriendBookViewModelTests {
    @Test func addSaysWhatTheReaderTook() async {
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: .preview, caching: false)

        let added = await viewModel.add(.read, as: .book, hidden: false)

        #expect(added)
        #expect(viewModel.added == .read)
    }

    /// « Ne pas partager » ticked in the menu: the copy is asked for hidden.
    @Test func aBookTakenWithoutSharingIsAskedForHidden() async {
        let sent = Calls()
        var client = FriendsClient.preview
        client.addBook = { _, _, status, _, hidden in sent.record("\(status) \(hidden)") }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)

        _ = await viewModel.add(.toRead, as: .book, hidden: true)

        #expect(sent.all == ["\(CopiedStatus.toRead) true"])
    }

    @Test func refusedAddSaysSo() async {
        var client = FriendsClient.preview
        client.addBook = { _, _, _, _, _ in throw Boom() }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)

        let added = await viewModel.add(.toRead, as: .book, hidden: false)

        #expect(added == false)
        #expect(viewModel.added == nil)
        #expect(viewModel.addFailed != nil)
    }

    @Test func seriesRowListsEveryVolumeOfTheCatalogue() async {
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: .preview, caching: false)
        await viewModel.load()

        await viewModel.loadSagaVolumes()

        #expect(viewModel.sagaVolumes.map(\.id) == ["preview", "kkc-2", "kkc-3", "missing-main-4"])
    }

    @Test func seriesRowHoldsTheFriendsVolumesWithoutACatalogue() async {
        var client = FriendsClient.preview
        client.sagaVolumes = { _, _ in FriendSagaShelf(volumes: FriendBook.previewSaga) }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)
        await viewModel.load()

        await viewModel.loadSagaVolumes()

        #expect(viewModel.sagaVolumes.map(\.id) == ["preview", "kkc-2", "kkc-3"])
    }

    @Test func seriesRowPlacesTheBookInTheCatalogueWhenTheFriendSharesNoOther() async {
        var client = FriendsClient.preview
        client.sagaVolumes = { _, _ in FriendSagaShelf(volumes: [], spine: FriendBook.previewSpine) }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)
        await viewModel.load()

        await viewModel.loadSagaVolumes()

        #expect(viewModel.sagaVolumes.map(\.id) == ["preview", "missing-main-2", "missing-main-3", "missing-main-4"])
    }

    @Test func aVolumeTheFriendLacksOpensItsOwnPage() async throws {
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: .preview, caching: false)
        await viewModel.load()
        await viewModel.loadSagaVolumes()

        let fourth = DiscoveredVolume(number: 4, title: "Les Portes de pierre", date: nil, isbn13: nil, coverURL: nil)
        guard case let .unowned(opened) = try #require(viewModel.destination(ofLacking: fourth)) else {
            Issue.record("The volume opens its page")
            return
        }
        #expect(opened.volume.number == 4)
        #expect(opened.saga.series.seriesId == viewModel.entry?.book.series?.id)
    }

    @Test func aVolumeTheFriendLacksOpensTheReadersCopy() async throws {
        let held = Book(
            id: "mine-2", title: "La Peur du sage", authors: ["Patrick Rothfuss"],
            series: SeriesMembership(id: "kkc", name: "Chronique du tueur de roi", volume: 2, kind: .main),
            status: .read
        )
        var client = FriendsClient.preview
        client.sagaVolumes = { _, _ in
            FriendSagaShelf(volumes: [], spine: FriendBook.previewSpine, mine: [held])
        }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)
        await viewModel.load()
        await viewModel.loadSagaVolumes()

        let second = DiscoveredVolume(number: 2, title: "T2", date: nil, isbn13: nil, coverURL: nil)
        guard case let .mine(book) = try #require(viewModel.destination(ofLacking: second)) else {
            Issue.record("The reader's copy opens")
            return
        }
        #expect(book.id == "mine-2")
    }

    @Test func seriesRowKeepsTheBookAloneWhenTheVolumesFail() async {
        var client = FriendsClient.preview
        client.sagaVolumes = { _, _ in throw Boom() }
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: client, caching: false)
        await viewModel.load()

        await viewModel.loadSagaVolumes()

        #expect(viewModel.sagaVolumes.isEmpty)
    }

    @Test func seriesRowKeepsTheBooksHeardOrReadAsThisOne() {
        func volume(_ id: String, _ number: Int, _ format: BookFormat) -> Book {
            Book(
                id: id, title: id, authors: [], format: format,
                series: SeriesMembership(id: "s", name: "S", volume: number, kind: .main), status: .read
            )
        }
        let heard = [volume("a1", 1, .audiobook), volume("a2", 2, .audiobook)]
        let read = [volume("p1", 1, .book), volume("p2", 2, .book)]

        #expect(FriendBookViewModel.railVolumes(of: heard[1], among: read + heard).map(\.id) == ["a1", "a2"])
        #expect(FriendBookViewModel.railVolumes(of: read[0], among: heard).isEmpty)
    }

    @Test func awaitedEditionShowsAtOnceAndGivesWayToTheAnswer() async {
        let viewModel = FriendBookViewModel(friendId: "camille", bookId: "preview", client: .preview, caching: false)
        await viewModel.load()

        viewModel.awaitEdition(.audiobook)

        #expect(viewModel.offer.awaited.count == 1)
        let pending = viewModel.offer.awaited[0]
        await viewModel.stopAwaiting(pending)
        #expect(viewModel.offer.awaited.isEmpty)
    }
}

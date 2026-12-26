import Foundation
import Testing
import UIKit
@testable import Shiori

private struct Unreachable: Error {}

@MainActor
struct ShareListsViewModelTests {
    private let gifts = ShareListSummary(list: .wishlist, count: 1, books: [SharedBook(title: "Dune")])
    private let loved = ShareListSummary(list: .loved, count: 2, books: [SharedBook(title: "Hyperion")])

    private func client(
        lists: [ShareListSummary] = [],
        books: [Book] = [],
        wishlist: Wishlist = Wishlist(),
        failing: Bool = false,
        reads: ShareReads = ShareReads()
    ) -> ShareListsClient {
        ShareListsClient(
            lists: {
                await reads.add("lists")
                if failing { throw Unreachable() }
                return lists
            },
            shelf: { query, _, _ in
                await reads.add(query.shareable ? "shareable shelf" : "shelf")
                if failing { throw Unreachable() }
                return LibraryPageResult(books: books, hasMore: false)
            },
            lovedSeries: { _ in [] },
            wishlist: {
                await reads.add("wishlist")
                if failing { throw Unreachable() }
                return wishlist
            },
            artwork: { _ in ShareArtwork() }
        )
    }

    private let dune = Book(id: "dune", title: "Dune", authors: ["Frank Herbert"], status: .read)

    @Test func theListsThePageHoldsAreNotReadAgain() async {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .loved, lists: [gifts, loved], client: client(reads: reads))
        await model.loadLists()
        #expect(model.selected == .loved)
        #expect(await reads.all.isEmpty)
    }

    @Test func withoutThemTheyAreRead() async {
        let model = ShareListsViewModel(opening: .loved, client: client(lists: [gifts, loved]))
        #expect(model.lists == nil)
        await model.loadLists()
        #expect(model.lists == [gifts, loved])
    }

    @Test func theListAskedForBeingEmptyNoOtherTakesItsPlace() async {
        let model = ShareListsViewModel(opening: .wishlist, client: client(lists: [loved]))
        await model.loadLists()
        #expect(model.lists?.isEmpty == true)
    }

    @Test func listsThatCannotBeReadSaySoAndMayBeAskedAgain() async {
        let connection = Connection()
        var client = client()
        client.lists = { [loved] in
            guard await connection.isUp else { throw Unreachable() }
            return [loved]
        }
        let model = ShareListsViewModel(opening: .loved, client: client)
        await model.load()
        #expect(model.lists == nil)
        #expect(model.errorMessage != nil)
        await connection.restore()
        await model.load()
        #expect(model.lists == [loved])
        #expect(model.errorMessage == nil)
        #expect(model.artworks[.loved] != nil)
    }

    @Test func theImageOfTheListInFrontIsSentWithoutReadingItsMessage() async throws {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .wishlist, lists: [gifts, loved], client: client(reads: reads))
        await model.share()
        guard case let .image(image, list) = try #require(model.shared).content else {
            Issue.record("a message was sent for an image")
            return
        }
        #expect(list == .wishlist)
        #expect(image.size.width * image.scale == 1080)
        #expect(image.size.height * image.scale == 1920)
        #expect(await reads.all.isEmpty)
    }

    @Test func theImagesOnTheirWayAreNotLoadedAgainToBeSent() async {
        let reads = ShareReads()
        var client = client()
        client.artwork = { _ in
            await reads.add("artwork")
            await Task.yield()
            return ShareArtwork()
        }
        let model = ShareListsViewModel(opening: .loved, lists: [loved], client: client)
        async let shown: Void = model.loadArtworks()
        async let sent: Void = model.share()
        _ = await (shown, sent)
        #expect(await reads.all.count == 1)
        #expect(model.shared != nil)
    }

    @Test func aMessageShownWhileItIsSentIsReadOnce() async {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .loved, lists: [loved], format: .message, client: client(books: [dune], reads: reads))
        async let shown: Void = model.loadMessage(of: .loved)
        async let sent: Void = model.share()
        _ = await (shown, sent)
        #expect(await reads.all.count == 1)
        #expect(model.shared != nil)
    }

    @Test func theYearLeavesOutTheBooksNotToShare() async {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .readLastYear, format: .message, client: client(books: [dune], reads: reads))
        await model.loadMessage(of: .readLastYear)
        #expect(await reads.all == ["shareable shelf"])
    }

    @Test func aMessageLeavesOutTheBooksNotToShare() async throws {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .loved, lists: [loved], format: .message, client: client(books: [dune], reads: reads))
        await model.share()
        guard case let .message(text) = try #require(model.shared).content else {
            Issue.record("an image was sent for a message")
            return
        }
        #expect(text.contains("Dune"))
        #expect(await reads.all == ["shareable shelf"])
    }

    @Test func aMessageShownThenSentIsReadOnce() async {
        let reads = ShareReads()
        let model = ShareListsViewModel(opening: .loved, lists: [loved], format: .message, client: client(books: [dune], reads: reads))
        await model.loadMessage(of: .loved)
        await model.share()
        #expect(model.messages[.loved]?.bookCount == 1)
        #expect(await reads.all.count == 1)
    }

    @Test func anEmptyMessageSaysSoInsteadOfSharing() async {
        let model = ShareListsViewModel(opening: .wishlist, lists: [gifts], format: .message, client: client())
        await model.share()
        #expect(model.notice == .empty(.wishlist))
        #expect(model.shared == nil)
    }

    @Test func aMessageThatCannotBeReadSaysSo() async {
        let model = ShareListsViewModel(opening: .loved, lists: [loved], format: .message, client: client(failing: true))
        await model.loadMessage(of: .loved)
        #expect(model.unreadable == [.loved])
        #expect(model.notice == nil)
        await model.share()
        #expect(model.notice == .failed)
        #expect(model.shared == nil)
    }
}

private actor Connection {
    private(set) var isUp = false
    func restore() { isUp = true }
}

private actor ShareReads {
    private(set) var all: [String] = []
    func add(_ read: String) { all.append(read) }
}

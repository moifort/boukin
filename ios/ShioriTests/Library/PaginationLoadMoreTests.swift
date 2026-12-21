import Foundation
import os
import Testing
@testable import Shiori

private func book(_ id: String) -> Book {
    Book(id: id, title: id, authors: ["Frank Herbert"], status: .read)
}

private func narrator(_ key: String) -> FollowedNarrator {
    FollowedNarrator(key: key, name: key, indexLetter: "A", shelvedAt: nil, books: [])
}

private final class Gate: Sendable {
    private struct State {
        var opened = false
        var continuation: CheckedContinuation<Void, Never>?
    }

    private let state = OSAllocatedUnfairLock(initialState: State())

    func wait() async {
        await withCheckedContinuation { continuation in
            let alreadyOpen = state.withLock { current -> Bool in
                if current.opened { return true }
                current.continuation = continuation
                return false
            }
            if alreadyOpen { continuation.resume() }
        }
    }

    func open() {
        let pending = state.withLock { current -> CheckedContinuation<Void, Never>? in
            current.opened = true
            let next = current.continuation
            current.continuation = nil
            return next
        }
        pending?.resume()
    }
}

@MainActor
struct PaginationLoadMoreTests {
    @Test func bookShelfLoadMoreRecoversAfterCancellation() async {
        let cancelOnce = OSAllocatedUnfairLock(initialState: true)
        var client = LibraryClient()
        client.shelf = { _, limit, after in
            if after == nil {
                return LibraryPageResult(books: (1...limit).map { book("p1-\($0)") }, hasMore: true)
            }
            let shouldCancel = cancelOnce.withLock { flag -> Bool in
                defer { flag = false }
                return flag
            }
            if shouldCancel { throw CancellationError() }
            return LibraryPageResult(books: [book("p2-1")], hasMore: false)
        }
        let viewModel = BookShelfViewModel(client: client, caching: false)
        await viewModel.load()
        let firstCount = viewModel.books.count

        await viewModel.loadMore()
        #expect(viewModel.isLoadingMore == false)
        #expect(viewModel.books.count == firstCount)

        await viewModel.loadMore()
        #expect(viewModel.isLoadingMore == false)
        #expect(viewModel.books.count == firstCount + 1)
        #expect(viewModel.books.last?.id == "p2-1")
    }

    @Test func bookShelfLoadMoreRecoversWhenReloadSupersedesIt() async {
        let entered = Gate()
        let release = Gate()
        let firstMore = OSAllocatedUnfairLock(initialState: true)
        var client = LibraryClient()
        client.shelf = { _, limit, after in
            if after == nil {
                return LibraryPageResult(books: (1...limit).map { book("p1-\($0)") }, hasMore: true)
            }
            let isFirst = firstMore.withLock { flag -> Bool in
                defer { flag = false }
                return flag
            }
            if isFirst {
                entered.open()
                await release.wait()
                return LibraryPageResult(books: [book("stale")], hasMore: false)
            }
            return LibraryPageResult(books: [book("p2-1")], hasMore: false)
        }
        let viewModel = BookShelfViewModel(client: client, caching: false)
        await viewModel.load()
        let firstCount = viewModel.books.count

        let stale = Task { await viewModel.loadMore() }
        await entered.wait()
        await viewModel.load()
        release.open()
        await stale.value

        #expect(viewModel.isLoadingMore == false)
        await viewModel.loadMore()
        #expect(viewModel.books.count == firstCount + 1)
        #expect(viewModel.books.last?.id == "p2-1")
    }

    @Test func personListLoadMoreRecoversAfterCancellation() async {
        let cancelOnce = OSAllocatedUnfairLock(initialState: true)
        let viewModel = PersonListViewModel<FollowedNarrator>(cacheName: "narrators", caching: false) { limit, after, _ in
            if after == nil {
                let first = (1...limit).map { narrator("n1-\($0)") }
                return CursorPage(items: first, hasMore: true, endCursor: first.last?.id)
            }
            let shouldCancel = cancelOnce.withLock { flag -> Bool in
                defer { flag = false }
                return flag
            }
            if shouldCancel { throw CancellationError() }
            return CursorPage(items: [narrator("n2-1")], hasMore: false, endCursor: "n2-1")
        }
        await viewModel.load()
        let firstCount = viewModel.people.count

        await viewModel.loadMore()
        #expect(viewModel.isLoadingMore == false)
        #expect(viewModel.people.count == firstCount)

        await viewModel.loadMore()
        #expect(viewModel.isLoadingMore == false)
        #expect(viewModel.people.count == firstCount + 1)
        #expect(viewModel.people.last?.id == "n2-1")
    }
}

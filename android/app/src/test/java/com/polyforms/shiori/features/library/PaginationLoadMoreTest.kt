package com.polyforms.shiori.features.library

import com.polyforms.shiori.features.authors.FollowedAuthor
import com.polyforms.shiori.features.authors.PersonListViewModel
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.CursorPage
import com.polyforms.shiori.shared.FollowedSeries
import com.polyforms.shiori.shared.ReadingStatus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Test

class PaginationLoadMoreTest {
    private fun book(id: String) = Book(
        id = id,
        title = id,
        authors = listOf("Frank Herbert"),
        status = ReadingStatus.READ,
    )

    private fun author(key: String) = FollowedAuthor(
        key = key,
        name = key,
        indexLetter = "A",
        bookCount = 1,
        seriesCount = 0,
        favoriteCount = 0,
        averageRating = null,
        shelvedAt = null,
        books = emptyList(),
    )

    private fun client(onShelf: suspend (limit: Int, after: String?) -> LibraryPageResult): LibraryClient = object : LibraryClient {
        override suspend fun shelves(view: ShelvesView) = LibraryShelves()
        override suspend fun shelf(query: ShelfQuery, limit: Int, after: String?) = onShelf(limit, after)
        override suspend fun pile(view: ShelvesView) = error("unused")
        override suspend fun lovedSeries(view: ShelvesView): List<FollowedSeries> = emptyList()
        override suspend fun setStatus(id: String, status: ReadingStatus) = error("unused")
        override suspend fun setFavorite(id: String, favorite: Boolean) = error("unused")
        override suspend fun queueNext(id: String) = error("unused")
        override suspend fun removeRating(id: String) = error("unused")
        override suspend fun rate(id: String, stars: Double) = error("unused")
        override suspend fun delete(id: String) = error("unused")
    }

    @Test fun bookShelfStaleLoadMoreDoesNotResetNewGenerationsLoadingState() = runBlocking {
        val staleEntered = CompletableDeferred<Unit>()
        val staleRelease = CompletableDeferred<Unit>()
        val freshEntered = CompletableDeferred<Unit>()
        val freshRelease = CompletableDeferred<Unit>()
        var moreCalls = 0

        val viewModel = BookShelfViewModel(
            client = client { limit, after ->
                if (after == null) {
                    LibraryPageResult((1..limit).map { book("p1-$it") }, hasMore = true)
                } else {
                    moreCalls += 1
                    when (moreCalls) {
                        1 -> {
                            staleEntered.complete(Unit)
                            staleRelease.await()
                            LibraryPageResult(listOf(book("stale")), hasMore = false)
                        }
                        2 -> {
                            freshEntered.complete(Unit)
                            freshRelease.await()
                            LibraryPageResult(listOf(book("p2-1")), hasMore = false)
                        }
                        else -> LibraryPageResult(listOf(book("duplicate")), hasMore = false)
                    }
                }
            },
            scope = this,
            caching = false,
        )
        viewModel.load()
        val firstCount = viewModel.books.size

        val stale = launch { viewModel.loadMore() }
        staleEntered.await()

        // A reload bumps generation and resets isLoadingMore so pagination can start for the fresh generation.
        viewModel.load()
        val fresh = launch { viewModel.loadMore() }
        freshEntered.await()

        // The stale loadMore finishes while the fresh one is still in flight; it must not clear isLoadingMore.
        staleRelease.complete(Unit)
        stale.join()
        yield()

        // A second loadMore during the fresh load must still be ignored.
        viewModel.loadMore()
        assertEquals(2, moreCalls)

        freshRelease.complete(Unit)
        fresh.join()
        assertEquals(firstCount + 1, viewModel.books.size)
        assertEquals("p2-1", viewModel.books.last().id)
    }

    @Test fun personListStaleLoadMoreDoesNotResetNewGenerationsLoadingState() = runBlocking {
        val staleEntered = CompletableDeferred<Unit>()
        val staleRelease = CompletableDeferred<Unit>()
        val freshEntered = CompletableDeferred<Unit>()
        val freshRelease = CompletableDeferred<Unit>()
        var moreCalls = 0

        val viewModel = PersonListViewModel(
            cacheName = "authors",
            serializer = FollowedAuthor.serializer(),
            scope = this,
            caching = false,
        ) { limit, after, _ ->
            if (after == null) {
                val first = (1..limit).map { author("a1-$it") }
                CursorPage(first, hasMore = true, endCursor = first.last().id)
            } else {
                moreCalls += 1
                when (moreCalls) {
                    1 -> {
                        staleEntered.complete(Unit)
                        staleRelease.await()
                        CursorPage(listOf(author("stale")), hasMore = false, endCursor = "stale")
                    }
                    2 -> {
                        freshEntered.complete(Unit)
                        freshRelease.await()
                        CursorPage(listOf(author("a2-1")), hasMore = false, endCursor = "a2-1")
                    }
                    else -> CursorPage(listOf(author("duplicate")), hasMore = false, endCursor = "duplicate")
                }
            }
        }
        viewModel.load()
        val firstCount = viewModel.people.size

        val stale = launch { viewModel.loadMore() }
        staleEntered.await()

        viewModel.load()
        val fresh = launch { viewModel.loadMore() }
        freshEntered.await()

        staleRelease.complete(Unit)
        stale.join()
        yield()

        viewModel.loadMore()
        assertEquals(2, moreCalls)

        freshRelease.complete(Unit)
        fresh.join()
        assertEquals(firstCount + 1, viewModel.people.size)
        assertEquals("a2-1", viewModel.people.last().id)
    }
}

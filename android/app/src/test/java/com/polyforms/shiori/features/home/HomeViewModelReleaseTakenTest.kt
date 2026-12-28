package com.polyforms.shiori.features.home

import kotlinx.coroutines.yield
import kotlinx.coroutines.launch
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.CompletableDeferred
import com.polyforms.shiori.features.friends.ReceivedRecommendation
import com.polyforms.shiori.features.home.components.organisms.HomeHeroItem
import java.net.UnknownHostException
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoveryPage
import com.polyforms.shiori.features.discover.DismissalReason
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoice
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.home.components.organisms.RecommendationTake
import com.polyforms.shiori.features.news.ReleaseSource
import com.polyforms.shiori.features.news.UpcomingRelease
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.molecules.TakenState
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class HomeViewModelReleaseTakenTest {
    private fun suggestion(id: String, chartKey: String? = null) = Suggestion(
        id = id,
        format = ReleaseFormat.BOOK,
        title = id,
        originalTitle = id,
        originalLanguage = null,
        authors = listOf("Author"),
        reason = "Reason",
        short = "Short",
        references = emptyList(),
        state = AwaitedState.AVAILABLE,
        watched = false,
        date = null,
        coverURL = null,
        storeURL = null,
        awaitableFormats = emptyList(),
        awaitedEditionId = null,
    ).copy(chartKey = chartKey)

    private fun client(
        onPopular: suspend () -> List<Suggestion> = { emptyList() },
        onDiscoveries: suspend () -> MonthlyDiscoveries = { MonthlyDiscoveries("2026-12", MonthlyDiscoveries.Status.READY, emptyList()) },
        calls: MutableList<String> = mutableListOf(),
        onDismissRecommendation: suspend (Boolean) -> Unit = {},
    ): HomeClient = object : HomeClient {
        override suspend fun popular() = onPopular()
        override suspend fun dismissRecommendation(id: String, dismissed: Boolean) = onDismissRecommendation(dismissed)
        override suspend fun dashboard() = Dashboard(
            currentYear = 2026,
            booksPerYear = emptyList(),
            pagesPerMonth = emptyList(),
            hoursPerMonth = emptyList(),
            reading = emptyList(),
            lastFinished = null,
            toReadCount = 0,
            genres = emptyList(),
            series = emptyList(),
            libraryIsEmpty = false,
        )
        override suspend fun discoveries() = onDiscoveries()
        override suspend fun lookUpDiscoveries() = onDiscoveries()
        override suspend fun discovery(format: ReleaseFormat) = DiscoveryPage(emptyList(), emptyList(), 0, 0)
        override suspend fun awaited(format: ReleaseFormat) = WishlistFixtures.wishlist.awaited.filter { it.format == format }
        override suspend fun dismissSuggestion(id: String, reason: DismissalReason) {}
        override suspend fun stopAwaiting(editionId: String) { calls += "stop $editionId" }
        override suspend fun reconsiderSuggestion(id: String) {}
        override suspend fun genreInsights() = GenreInsights(0, emptyList(), emptyList(), emptyList(), null, null, null, null, null, emptyList())
        override suspend fun addBook(draft: BookDraft): String {
            calls += "add ${draft.title} ${draft.format} ${draft.status}"
            return "book-1"
        }
        override suspend fun wish(draft: BookDraft): String {
            calls += "wish ${draft.title} ${draft.format}"
            return "wish-1"
        }
        override suspend fun removeWish(wishId: String) { calls += "unwish $wishId" }
        override suspend fun deleteBook(id: String) { calls += "delete $id" }
        override suspend fun awaitEdition(draft: BookDraft, format: ReleaseFormat) = "edition-1"
        override suspend fun finish(bookId: String) {}
        override suspend fun recordPage(bookId: String, page: Int?, status: ReadingStatus?) {}
        override suspend fun rate(bookId: String, stars: Double) {}
    }

    private fun news(title: String?) = HomeRelease.Announced(
        UpcomingRelease(
            id = "news", source = ReleaseSource.AUTHOR, format = BookFormat.BOOK, title = title, authors = listOf("Martha Wells"),
            date = "2026-12-10", coverURL = null, seriesName = null, volume = null, author = null, sagaRating = null, sagaFavorite = false,
        ),
    )

    @Test
    fun `a release taken from the hero is taken back by its capsule`() = runBlocking {
        val calls = mutableListOf<String>()
        val viewModel = HomeViewModel(client(calls = calls), scope = this, caching = false)
        val release = news("Platform Decay")

        assertTrue(viewModel.take(release, RecommendationTake.Add(CopiedStatus.READ, BookFormat.AUDIOBOOK, hidden = true)))
        assertTrue(viewModel.take(release, null))
        assertTrue(viewModel.take(release, RecommendationTake.Wish(ReleaseFormat.BOOK)))
        assertTrue(viewModel.take(release, null))
        assertEquals(listOf("add Platform Decay AUDIOBOOK READ", "delete book-1", "wish Platform Decay BOOK", "unwish wish-1"), calls)
    }

    @Test
    fun `an edition awaited says so and may be given up, and nameless news offers nothing`() = runBlocking {
        val calls = mutableListOf<String>()
        val viewModel = HomeViewModel(client(calls = calls), scope = this, caching = false)
        val edition = WishlistFixtures.wishlist.awaited.first()
        val awaited = HomeRelease.Awaited(edition)

        assertEquals(TakenState.Awaited(edition.format), awaited.awaitedState)
        assertNull(awaited.draft)
        assertTrue(viewModel.take(awaited, null))
        assertEquals(listOf("stop ${edition.id}"), calls)
        assertFalse(viewModel.take(news(null), RecommendationTake.Wish(ReleaseFormat.BOOK)))
    }

    @Test
    fun `a reload asked during a load waits for it and asks again`() = runBlocking {
        var asked = 0
        val answered = CompletableDeferred<Unit>()
        val base = client()
        val viewModel = HomeViewModel(
            object : HomeClient by base {
                override suspend fun dashboard(): Dashboard {
                    asked += 1
                    answered.await()
                    return base.dashboard()
                }
            },
            scope = this,
            caching = false,
        )
        val onReturn = launch { viewModel.load() }
        while (asked == 0) yield()
        // Whoever resumes first finds the load over.
        val pull = launch {
            viewModel.load()
            assertFalse(viewModel.isLoading)
        }
        yield()
        answered.complete(Unit)
        pull.join()
        onReturn.join()

        assertEquals(2, asked)
        assertFalse(viewModel.isLoading)
    }

    @Test
    fun `a load outlives whoever started it`() = runBlocking {
        var asked = 0
        val answered = CompletableDeferred<Unit>()
        val base = client()
        val viewModel = HomeViewModel(
            object : HomeClient by base {
                override suspend fun dashboard(): Dashboard {
                    asked += 1
                    answered.await()
                    return base.dashboard()
                }
            },
            scope = this,
            caching = false,
        )
        val left = launch { viewModel.load() }
        while (asked == 0) yield()
        left.cancelAndJoin()

        // Still on its way: asked again, it is joined rather than doubled.
        assertTrue(viewModel.isLoading)
        val back = launch { viewModel.load() }
        yield()
        assertEquals(1, asked)
        answered.complete(Unit)
        back.join()
        assertEquals(2, asked)
    }

    @Test
    fun `the editions awaited reach the wishlist's rail with the releases`() = runBlocking {
        val viewModel = HomeViewModel(client(), scope = this, caching = false)
        viewModel.reloadReleases()
        assertEquals(WishlistFixtures.wishlist.awaited.map { it.id }.toSet(), viewModel.awaited.map { it.id }.toSet())
    }

    @Test
    fun `a recommendation the server would not turn down leads again until it is`() = runBlocking {
        var isRefused = true
        val viewModel = HomeViewModel(
            client(onDismissRecommendation = { if (isRefused) throw UnknownHostException() }),
            scope = this,
            caching = false,
        )
        val sent = ReceivedRecommendation(
            id = "sent", sentAt = Instant.now(), friendId = "marc", friendName = "Marc",
            bookId = "dune", title = "Dune", authors = listOf("Frank Herbert"), format = BookFormat.BOOK,
        )

        // Its page had left already.
        assertFalse(viewModel.dismiss(sent, true))
        assertEquals(listOf(sent), viewModel.recommendations)

        isRefused = false
        assertTrue(viewModel.dismiss(sent, true))
        assertEquals(listOf(sent), viewModel.recommendations)
        viewModel.hideFromHero(HomeHeroItem.Recommendation(sent))
        assertTrue(viewModel.recommendations.isEmpty())
    }

    @Test
    fun releaseTakenReloadsPopularAndDropsDismissedPopularBook() = runBlocking {
        val month = MonthlyDiscoveries.month(Instant.now())
        val first = suggestion("pop-1", chartKey = "key-1")
        val second = suggestion("pop-2", chartKey = "key-2")
        var popularResponses = listOf(first, second)
        var popularCalls = 0
        var discoveryCalls = 0

        val viewModel = HomeViewModel(
            client = client(
                onPopular = {
                    popularCalls += 1
                    popularResponses
                },
                onDiscoveries = {
                    discoveryCalls += 1
                    MonthlyDiscoveries(month, MonthlyDiscoveries.Status.READY, emptyList())
                },
            ),
            scope = this,
            caching = false,
        )

        viewModel.loadPopular()
        assertEquals(listOf("pop-1", "pop-2"), viewModel.popular.map { it.id })

        // Dismissing holds the popular book on screen until releaseTaken().
        viewModel.choose(first, DiscoveryChoice.NotInterested)
        popularResponses = listOf(second)
        viewModel.loadPopular()
        assertEquals(listOf("pop-1", "pop-2"), viewModel.popular.map { it.id })

        // Leaving the page releases taken popular items and reloads popular from the server.
        viewModel.releaseTaken()
        assertEquals(listOf("pop-2"), viewModel.popular.map { it.id })
        assertEquals(3, popularCalls)
        assertEquals(0, discoveryCalls)
    }
}

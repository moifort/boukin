package com.polyforms.shiori.features.home

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoveryPage
import com.polyforms.shiori.features.discover.DismissalReason
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoice
import com.polyforms.shiori.shared.ReadingStatus
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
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
        onPopular: suspend () -> List<Suggestion>,
        onDiscoveries: suspend () -> MonthlyDiscoveries,
    ): HomeClient = object : HomeClient {
        override suspend fun popular() = onPopular()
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
        override suspend fun awaited(format: ReleaseFormat) = emptyList<AwaitedEdition>()
        override suspend fun dismissSuggestion(id: String, reason: DismissalReason) {}
        override suspend fun stopAwaiting(editionId: String) {}
        override suspend fun reconsiderSuggestion(id: String) {}
        override suspend fun genreInsights() = GenreInsights(0, emptyList(), emptyList(), emptyList(), null, null, null, null, null, emptyList())
        override suspend fun addBook(draft: BookDraft) = "book-1"
        override suspend fun wish(draft: BookDraft) = "wish-1"
        override suspend fun deleteBook(id: String) {}
        override suspend fun awaitEdition(draft: BookDraft, format: ReleaseFormat) = "edition-1"
        override suspend fun finish(bookId: String) {}
        override suspend fun recordPage(bookId: String, page: Int?, status: ReadingStatus?) {}
        override suspend fun rate(bookId: String, stars: Double) {}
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
        assertEquals(listOf("pop-1", "pop-2"), viewModel.heroDiscoveries?.suggestions?.map { it.id })

        // Dismissing holds the popular book on screen until releaseTaken().
        viewModel.choose(first, DiscoveryChoice.NotInterested)
        popularResponses = listOf(second)
        viewModel.loadPopular()
        assertEquals(listOf("pop-1", "pop-2"), viewModel.heroDiscoveries?.suggestions?.map { it.id })

        // Leaving the page releases taken popular items and reloads popular from the server.
        viewModel.releaseTaken()
        assertEquals(listOf("pop-2"), viewModel.heroDiscoveries?.suggestions?.map { it.id })
        assertEquals(3, popularCalls)
        assertEquals(0, discoveryCalls)
    }
}

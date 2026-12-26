package com.polyforms.shiori.features.narrators

import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.authors.PersonCorrection
import com.polyforms.shiori.features.authors.PortraitChoice
import com.polyforms.shiori.shared.CursorPage
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The AI looks a narrator up while their page is on screen, its heart at hand: the page it answers was read before the tap. */
class NarratorHeartDuringLookupTest {
    private val described = NarratorPage(
        key = "bernard-gabay",
        name = "Bernard Gabay",
        portraitURL = null,
        favorite = false,
        bookCount = 0,
        readCount = 0,
        seriesCount = 0,
        averageRating = null,
        sagas = emptyList(),
        books = emptyList(),
        biography = "Comédien français.",
    )

    private fun client(answer: CompletableDeferred<NarratorPage>): NarratorsClient = object : NarratorsClient {
        override suspend fun page(key: String, name: String?) = described.copy(biography = null, isAwaitingCatalogue = true)
        override suspend fun catalogue(key: String, name: String?) = answer.await()
        override suspend fun correct(key: String, correction: PersonCorrection): NarratorPage? = null
        override suspend fun portraitChoices(key: String) = emptyList<PortraitChoice>()
        override suspend fun setFavorite(key: String, favorite: Boolean) = favorite
        override suspend fun list(limit: Int, after: String?, order: AuthorListOrder): CursorPage<FollowedNarrator> = error("not asked")
    }

    @Test
    fun `a narrator hearted during the lookup stays hearted`() = runBlocking {
        val answer = CompletableDeferred<NarratorPage>()
        val viewModel = NarratorViewModel("bernard-gabay", "Bernard Gabay", client(answer), this, caching = false)
        viewModel.load()

        val lookup = launch { viewModel.buildCatalogueIfAwaiting() }
        while (!viewModel.isCataloguing) yield()
        viewModel.toggleFavorite()
        answer.complete(described)
        lookup.join()

        assertEquals("Comédien français.", viewModel.page?.biography)
        assertTrue(viewModel.isFavorite)
    }

    @Test
    fun `a narrator's face is announced once found, and only then`() = runBlocking {
        for (face in listOf("https://example.com/face.jpg", null)) {
            val announced = mutableListOf<String>()
            val answer = CompletableDeferred(described.copy(portraitURL = face))
            val viewModel = NarratorViewModel("bernard-gabay", "Bernard Gabay", client(answer), this, caching = false) { url -> url?.let(announced::add) }
            viewModel.load()
            viewModel.buildCatalogueIfAwaiting()
            assertEquals(listOfNotNull(face), announced)
        }
    }
}

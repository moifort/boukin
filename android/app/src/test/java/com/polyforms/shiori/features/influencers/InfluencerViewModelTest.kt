package com.polyforms.shiori.features.influencers

import com.polyforms.shiori.features.authors.PortraitChoice
import com.polyforms.shiori.features.book.Change
import com.polyforms.shiori.features.influencers.components.pages.influencerCorrection
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private val described = InfluencerPage(handle = "@lecturesdelea", platforms = listOf(SocialPlatform.TIKTOK, SocialPlatform.OTHER), biography = "Fantasy et SF.")

private open class FakeInfluencers : InfluencersClient {
    override suspend fun page(name: String): InfluencerPage? = described.copy(biography = null, isAwaitingCatalogue = true)
    override suspend fun catalogue(name: String): InfluencerPage? = described
    override suspend fun list(order: InfluencerListOrder): List<FollowedInfluencer> = emptyList()
    override suspend fun setFavorite(name: String, favorite: Boolean) = favorite
    override suspend fun correct(name: String, correction: InfluencerCorrection): InfluencerPage? = null
    override suspend fun portraitChoices(name: String) = emptyList<PortraitChoice>()
}

class InfluencerViewModelTest {
    private fun followed(handle: String, books: List<Book> = emptyList()) = FollowedInfluencer(handle, emptyList(), null, 0, books)

    @Test
    fun `an influencer hearted during the lookup stays hearted`() = runBlocking {
        val answer = CompletableDeferred<InfluencerPage>()
        val viewModel = InfluencerViewModel("@lecturesdelea", object : FakeInfluencers() {
            override suspend fun catalogue(name: String) = answer.await()
        })
        viewModel.load()

        val lookup = launch { viewModel.buildCatalogueIfAwaiting() }
        while (!viewModel.isCataloguing) yield()
        viewModel.toggleFavorite()
        answer.complete(described)
        lookup.join()

        assertEquals("Fantasy et SF.", viewModel.page?.biography)
        assertTrue(viewModel.isFavorite)
    }

    @Test
    fun `a pill tapped while the list loads wins over the answer before it`() = runBlocking {
        val recent = CompletableDeferred<List<FollowedInfluencer>>()
        val viewModel = InfluencerListViewModel(object : FakeInfluencers() {
            override suspend fun list(order: InfluencerListOrder) = if (order == InfluencerListOrder.RECENT) recent.await() else listOf(followed("@a"))
        })
        val first = launch { viewModel.load() }
        yield()
        viewModel.show(InfluencerListOrder.NAME)
        recent.complete(listOf(followed("@z")))
        first.join()

        assertEquals(listOf("@a"), viewModel.influencers.map { it.handle })
        assertEquals(false, viewModel.isLoading)
    }

    @Test
    fun `the letter and the networks are read off the account`() {
        assertEquals("L", described.initial)
        assertEquals("?", followed("@").initial)
        assertEquals("TikTok", described.networks)
        assertNull(described.copy(platforms = listOf(SocialPlatform.OTHER)).networks)
    }

    @Test
    fun `the books still to read come before the ones read or dropped`() {
        fun book(id: String, status: ReadingStatus) = Book(id = id, title = id, authors = emptyList(), status = status)
        val influencer = followed(
            "@lea",
            listOf(book("read", ReadingStatus.READ), book("pile", ReadingStatus.TO_READ), book("dropped", ReadingStatus.DROPPED), book("open", ReadingStatus.READING)),
        )
        assertEquals(listOf("pile", "open"), influencer.ahead.map { it.id })
        assertEquals(listOf("read", "dropped"), influencer.behind.map { it.id })
    }

    @Test
    fun `the form sends only what changed`() {
        val accounts = listOf(InfluencerAccount(SocialPlatform.TIKTOK, "@lea"))
        fun correction(text: String, handles: Map<SocialPlatform, String>) = influencerCorrection("Fantasy.", accounts, text, handles)

        assertTrue(correction(" Fantasy. ", mapOf(SocialPlatform.TIKTOK to "@lea ")).isEmpty)
        assertEquals(InfluencerCorrection(biography = Change.Clear), correction("", mapOf(SocialPlatform.TIKTOK to "@lea")))
        assertEquals(InfluencerCorrection(biography = Change.Set("SF.")), correction("SF.", mapOf(SocialPlatform.TIKTOK to "@lea")))
        // One handle changed sends them all; one emptied drops its network.
        assertEquals(
            listOf(InfluencerAccount(SocialPlatform.INSTAGRAM, "lea.lit")),
            correction("Fantasy.", mapOf(SocialPlatform.TIKTOK to " ", SocialPlatform.INSTAGRAM to "lea.lit")).accounts,
        )
    }
}

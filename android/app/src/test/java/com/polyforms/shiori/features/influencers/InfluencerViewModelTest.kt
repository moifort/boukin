package com.polyforms.shiori.features.influencers

import com.polyforms.shiori.features.authors.AuthorListOrder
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
    override suspend fun list(order: AuthorListOrder): List<FollowedInfluencer> = emptyList()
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
        val viewModel = influencerListViewModel(object : FakeInfluencers() {
            override suspend fun list(order: AuthorListOrder) = if (order == AuthorListOrder.RECENT) recent.await() else listOf(followed("@a"))
        }, this, caching = false)
        val first = launch { viewModel.load() }
        yield()
        viewModel.show(AuthorListOrder.NAME)
        recent.complete(listOf(followed("@z")))
        first.join()

        assertEquals(listOf("@a"), viewModel.people.map { it.handle })
        assertEquals(false, viewModel.isLoading)
    }

    @Test
    fun `the letter and the networks are read off the account`() {
        assertEquals("L", described.initial)
        assertEquals("?", followed("@").initials)
        // A handle read off a screenshot with a space after its "@".
        assertEquals("L", followed("@ lea").initials)
        assertEquals("TikTok", described.networks)
        assertNull(described.copy(platforms = listOf(SocialPlatform.OTHER)).networks)
    }

    @Test
    fun `the favourites are the hearted accounts alone`() = runBlocking {
        val everyone = listOf(followed("@lea").copy(favorite = true), followed("@marie"), followed("Hugo").copy(favorite = true))
        val viewModel = influencerListViewModel(object : FakeInfluencers() {
            override suspend fun list(order: AuthorListOrder) = everyone
        }, this, caching = false)

        viewModel.load()
        assertEquals(listOf("@lea", "@marie", "Hugo"), viewModel.people.map { it.handle })

        viewModel.show(AuthorListOrder.LOVED)
        assertEquals(listOf("@lea", "Hugo"), viewModel.people.map { it.handle })
        assertEquals(false, viewModel.hasMore)
    }

    @Test
    fun `an account is filed under its handle past the at`() {
        fun letter(handle: String) = followed(handle).indexLetter
        assertEquals("L", letter("@lecturesdelea"))
        assertEquals("L", letter("@ lecturesdelea"))
        assertEquals("E", letter("Élodie lit"))
        // Struck through: a mark that is no accent.
        assertEquals("M", letter("@m\u0336arie"))
        assertEquals("#", letter("@_pages"))
        assertEquals("#", letter("@42livres"))
        assertEquals("#", letter("@"))
    }

    @Test
    fun `an influencer's face is announced once found, and only then`() = runBlocking {
        for (face in listOf("https://example.com/face.jpg", null)) {
            val announced = mutableListOf<String>()
            val viewModel = InfluencerViewModel("@lecturesdelea", object : FakeInfluencers() {
                override suspend fun catalogue(name: String) = described.copy(avatarURL = face)
            }) { url -> url?.let(announced::add) }
            viewModel.load()
            viewModel.buildCatalogueIfAwaiting()
            assertEquals(listOfNotNull(face), announced)
        }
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

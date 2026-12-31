package com.polyforms.shiori.features.wishlist

import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedEditionViewModel
import com.polyforms.shiori.features.discover.DiscoverClient
import com.polyforms.shiori.features.discover.DiscoverFixtures
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.BookRecommendation
import java.net.UnknownHostException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** « Conseillé par » on a book not yet on the shelf: a wish, an edition awaited. */
class RecommendationOnTheListTest {
    private val advice = BookRecommendation("Marie", "Lis-le cet été.")
    private val drawn = WishlistFixtures.wishes[2].copy(genre = BookGenre.FANTASY)

    private fun wishes(answer: (BookRecommendation?) -> Wish) = object : WishlistClient by WishlistClient.live {
        override suspend fun setRecommendation(wishId: String, recommendation: BookRecommendation?) = answer(recommendation)
    }

    private fun discover(answer: (BookRecommendation?) -> AwaitedEdition) = object : DiscoverClient by DiscoverClient.live {
        override suspend fun setRecommendation(editionId: String, recommendation: BookRecommendation?) = answer(recommendation)
    }

    /** The server answers the wish as stored, without what was drawn for its release. */
    @Test
    fun `a wish takes the recommendation and keeps the rest of its page`() = runBlocking {
        val viewModel = WishViewModel(drawn, wishes { drawn.copy(genre = null, recommendation = it) }, DiscoverClient.live)
        assertNull(viewModel.setRecommendation(advice))
        assertEquals(advice, viewModel.wish.recommendation)
        assertEquals("Marie", viewModel.wish.recommendedBy)
        assertEquals(BookGenre.FANTASY, viewModel.wish.genre)

        assertNull(viewModel.setRecommendation(null))
        assertNull(viewModel.wish.recommendedBy)
    }

    @Test
    fun `an edition awaited takes it and keeps the rest of its page`() = runBlocking {
        val edition = DiscoverFixtures.awaitedFromFriend.copy(recommendedBy = null)
        val viewModel = AwaitedEditionViewModel(
            edition,
            discover { AwaitedEdition.pending(edition.format, edition.cover).copy(recommendation = it, recommendedBy = it?.recommenderName) },
        )
        assertNull(viewModel.setRecommendation(advice))
        assertEquals(edition.copy(recommendation = advice, recommendedBy = "Marie"), viewModel.edition)
    }

    @Test
    fun `a refusal is said in the sheet and changes nothing`() = runBlocking {
        val wish = WishViewModel(drawn, wishes { throw UnknownHostException() }, DiscoverClient.live)
        assertNotNull(wish.setRecommendation(advice))
        assertEquals(drawn, wish.wish)

        val edition = AwaitedEditionViewModel(DiscoverFixtures.awaitedFromFriend, discover { throw UnknownHostException() })
        assertNotNull(edition.setRecommendation(advice))
        assertNull(edition.edition.recommendation)
    }
}

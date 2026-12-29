package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.genre.GenreFixtures
import com.polyforms.shiori.features.wishlist.Wish
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.UnknownHostException

/** Whom Découvrir offers to heart, and the cards on their way out. */
class NewsHeartsAndTakesTest {
    private val author = PersonToHeart(PersonToHeart.Kind.AUTHOR, "martha-wells", "Martha Wells")

    @Test
    fun `a hearted card stays until the next visit, though nobody is left to offer`() = runTest {
        var missing = MissingFavorites(authors = PeopleToHeart(listOf(author)))
        val viewModel = NewsViewModel(
            object : NewsClient by NewsClient.preview {
                override suspend fun missingFavorites() = missing
                override suspend fun heart(person: PersonToHeart, isHearted: Boolean) { missing = MissingFavorites() }
            },
            scope = this,
            caching = false,
        )
        viewModel.load()
        viewModel.heart(author, true)
        viewModel.load()
        assertEquals(setOf(author.id), viewModel.hearted)
        assertEquals(listOf(author), viewModel.missingFavorites.authors.people)

        viewModel.loadOnAppear()
        assertTrue(viewModel.hearted.isEmpty())
        assertTrue(viewModel.missingFavorites.isEmpty)
    }

    @Test
    fun `a refused heart is taken back`() = runTest {
        val viewModel = NewsViewModel(
            object : NewsClient by NewsClient.preview {
                override suspend fun heart(person: PersonToHeart, isHearted: Boolean): Unit = throw UnknownHostException()
            },
            scope = this,
            caching = false,
        )
        viewModel.heart(author, true)
        assertTrue(viewModel.hearted.isEmpty())
    }

    @Test
    fun `a refused wish gives the button back and counts`() = runTest {
        val card = NewsCard.Discovery(GenreFixtures.popular.first())
        val viewModel = NewsViewModel(
            object : NewsClient by NewsClient.preview {
                override suspend fun wishDiscovery(draft: BookDraft, origin: Wish.Origin): String = throw UnknownHostException()
            },
            scope = this,
            caching = false,
        )
        viewModel.wish(card)
        assertNull(viewModel.wished.state(card, isWished = false))
        assertEquals(1, viewModel.wished.refusals(card))
    }

    @Test
    fun `the cards taken go with the visit, but the one whose page opened`() = runTest {
        val (first, second) = GenreFixtures.popular.map(NewsCard::Discovery)
        val viewModel = NewsViewModel(NewsClient.preview, scope = this, caching = false)
        viewModel.wish(first)
        viewModel.wish(second)
        viewModel.leaveTaken { it == second.key }
        assertEquals(setOf(first.key), viewModel.dismissed)

        viewModel.setHidden(true, second)
        assertEquals(setOf(first.key, second.key), viewModel.dismissed)
    }

    @Test
    fun `a card whose page is put away stays taken on the next visit`() = runTest {
        val card = NewsCard.Discovery(GenreFixtures.popular.first())
        val viewModel = NewsViewModel(NewsClient.preview, scope = this, caching = false)
        viewModel.wish(card)
        viewModel.loadOnAppear { it == card.key }
        assertTrue(card.key in viewModel.wished.takenHere)
        assertTrue(viewModel.dismissed.isEmpty())
    }
}

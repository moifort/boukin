package com.polyforms.shiori.features.genre

import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.news.NewsCard
import com.polyforms.shiori.features.news.NewsClient
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.components.molecules.TakenState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.UnknownHostException

class GenreViewModelTest {
    private val books = GenreFixtures.popular

    private fun client(
        pile: suspend (BookGenre) -> List<Book> = { GenreFixtures.content.pile },
        offers: suspend (BookGenre) -> GenreOffers = { GenreFixtures.content.offers!! },
    ): GenreClient = object : GenreClient {
        override suspend fun pile(genre: BookGenre) = pile.invoke(genre)
        override suspend fun offers(genre: BookGenre) = offers.invoke(genre)
    }

    private fun CoroutineScope.viewModel(client: GenreClient = client()) =
        GenreViewModel(BookGenre.SCIENCE_FICTION, client, NewsClient.preview, this)

    @Test
    fun `the genre opened is the one asked, for the pile and the offers`() = runTest {
        val asked = mutableListOf<BookGenre>()
        val viewModel = viewModel(client({ asked += it; GenreFixtures.content.pile }, { asked += it; GenreFixtures.content.offers!! }))
        viewModel.load()

        assertEquals(listOf(BookGenre.SCIENCE_FICTION, BookGenre.SCIENCE_FICTION), asked)
        assertEquals(GenreFixtures.content, viewModel.content)
        assertFalse(viewModel.isLoading)
        assertNull(viewModel.errorMessage)
    }

    @Test
    fun `a chart that does not answer leaves the pile`() = runTest {
        val viewModel = viewModel(client(offers = { throw UnknownHostException() }))
        viewModel.load()

        assertEquals(GenreFixtures.content.pile, viewModel.content.pile)
        // Unknown, not empty: the page must not say there is no chart.
        assertNull(viewModel.content.offers)
        assertNull(viewModel.errorMessage)
    }

    @Test
    fun `a failure over nothing is shown`() = runTest {
        val viewModel = viewModel(client({ throw UnknownHostException() }, { throw UnknownHostException() }))
        viewModel.load()

        assertTrue(viewModel.content.isEmpty)
        assertNotNull(viewModel.errorMessage)
    }

    @Test
    fun `a failure over books keeps them`() = runTest {
        var fails = false
        val viewModel = viewModel(
            client(
                { if (fails) throw UnknownHostException() else GenreFixtures.content.pile },
                { if (fails) throw UnknownHostException() else GenreOffers(popular = books) },
            ),
        )
        viewModel.load()
        fails = true
        viewModel.load()

        assertEquals(GenreFixtures.content.pile, viewModel.content.pile)
        assertEquals(books, viewModel.content.offers?.popular)
        assertNull(viewModel.errorMessage)
    }

    /** The server no longer offers a book once added: its card stays where it is, its button saying so. */
    @Test
    fun `a book just added keeps its place`() = runTest {
        var isAdded = false
        val viewModel = viewModel(client({ emptyList() }, { GenreOffers(popular = if (isAdded) books - books[1] else books) }))
        viewModel.load()
        val card = NewsCard.Discovery(books[1])
        viewModel.cards.add(card, CopiedStatus.TO_READ, BookFormat.BOOK)
        isAdded = true
        viewModel.load()

        assertEquals(books, viewModel.content.offers?.popular)
        assertEquals(TakenState.ToRead(false), viewModel.cards.wished.state(card, isWished = false))
    }

    @Test
    fun `a book turned down leaves once its eye has drained`() = runTest {
        val viewModel = viewModel()
        viewModel.load()
        val card = NewsCard.Discovery(books[0])
        viewModel.cards.dismiss(card)
        assertEquals(viewModel.content, viewModel.shown)

        viewModel.cards.setHidden(true, card)
        assertEquals(books.drop(1), viewModel.shown.offers?.popular)
        assertEquals(viewModel.content.offers?.winners, viewModel.shown.offers?.winners)
    }

    /** Added from its own page, no card says it: the book leaves the list. */
    @Test
    fun `a book taken elsewhere leaves`() = runTest {
        var isTaken = false
        val viewModel = viewModel(client({ emptyList() }, { GenreOffers(popular = if (isTaken) books.drop(1) else books) }))
        viewModel.load()
        isTaken = true
        viewModel.load()

        assertEquals(books.drop(1), viewModel.content.offers?.popular)
    }
}

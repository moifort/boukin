package com.polyforms.boukin.features.scan

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** What a shelf photo shares with friends, book by book and as a whole. */
class ShelfImportLocksTest {
    private fun book(id: Int, title: String? = "Livre $id", owned: Boolean = false) = DetectedBook(
        id = id, title = title, authors = emptyList(), publisher = null, language = null, format = null,
        seriesName = null, volume = null, box = NormalizedBox(0.0, 0.0, 1.0, 1.0), owned = owned,
    )

    private suspend fun detected(vararg books: DetectedBook) = ShelfImportViewModel(
        object : ScanClient by ScanClient.live {
            override suspend fun detectShelf(jpeg: ByteArray) = books.toList()
        },
    ).also { it.detect(ByteArray(0)) }

    @Test
    fun `a photo ticks what it read and the reader lacks`() = runBlocking {
        val viewModel = detected(book(1), book(2, owned = true), book(3, title = null))
        assertEquals(setOf(1), viewModel.ticked)
        assertFalse(viewModel.sharesNothing)
    }

    @Test
    fun `nothing is shared once every book to add is locked, and a book ticked then is locked too`() = runBlocking {
        val viewModel = detected(book(1), book(2, owned = true))
        viewModel.toggleHidden(1)
        assertTrue(viewModel.sharesNothing)

        viewModel.toggle(2)
        assertTrue(viewModel.books.all { it.hidden })
        assertTrue(viewModel.sharesNothing)
    }

    @Test
    fun `a book named by hand is ticked, and locked only while nothing is shared`() = runBlocking {
        val viewModel = detected(book(1), book(3, title = null))
        viewModel.correct(3, "  Dune ", listOf("Frank Herbert"))
        assertEquals("Dune", viewModel.books.last().title)
        assertTrue(3 in viewModel.ticked)
        assertFalse(viewModel.books.last().hidden)

        viewModel.shareNothing(true)
        assertTrue(viewModel.sharesNothing)
    }
}

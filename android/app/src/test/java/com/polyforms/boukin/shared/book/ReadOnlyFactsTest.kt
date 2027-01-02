package com.polyforms.boukin.shared.book

import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class ReadOnlyFactsTest {
    private fun lengthTiles(format: BookFormat) =
        Book(id = "b", title = "Fondation", authors = listOf("Isaac Asimov"), format = format, status = ReadingStatus.TO_READ)
            .readOnlyFactTiles.map { it.id }.filter { it == "duration" || it == "pageCount" }

    @Test
    fun `a recording of no known length is told by its duration, a book by its pages`() {
        assertEquals(listOf("duration"), lengthTiles(BookFormat.AUDIOBOOK))
        assertEquals(listOf("pageCount"), lengthTiles(BookFormat.BOOK))
    }
}

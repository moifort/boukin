package com.polyforms.shiori.features.book

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoveRatingTest {
    @Test
    fun `withdrawing a rating sends only unrate and leaves the shelf alone`() = runBlocking {
        val original = Book(id = "one", title = "Book", authors = emptyList(), status = ReadingStatus.READ, rating = 4.5)
        val cleared = original.copy(rating = null)
        lateinit var model: BookViewModel
        var saved = false
        val client = object : BookClient by BookClient.live {
            override suspend fun book(id: String) = original
            override suspend fun save(id: String, correction: BookCorrection, rating: RatingChange?): Book {
                assertEquals(original.id, id)
                assertEquals(cleared, model.book)
                assertTrue(correction.isEmpty)
                assertEquals(RatingChange.Unrate, rating)
                saved = true
                return cleared
            }
        }
        model = BookViewModel(original.id, client, this, caching = false)
        model.load()
        model.removeRating()
        assertTrue(saved)
        assertEquals(cleared, model.book)
    }
}

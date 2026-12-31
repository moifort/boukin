package com.polyforms.shiori.features.scan

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.CommunityRating
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The public's rating comes after the review opened, and only to the book it was asked for. */
class ScanRatingTest {
    private val rating = CommunityRating(4.6, 3412, CommunityRating.Source.GOODREADS)
    private val draft = BookDraft("Dune", listOf("Frank Herbert"))

    @Test
    fun `the rating joins the review`() = runBlocking {
        val asked = mutableListOf<Book>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun publicRating(book: Book): CommunityRating? = rating.also { asked.add(book) }
        })
        model.review(draft, emptyList())
        model.loadPublicRating(null, BookFormat.BOOK)
        assertEquals(rating, model.communityRating)
        assertEquals(listOf("Dune" to BookLanguage.FR), asked.map { it.title to it.language })
    }

    @Test
    fun `a rating that comes after the cover was taken again is dropped`() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val answer = CompletableDeferred<CommunityRating?>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun publicRating(book: Book): CommunityRating? {
                started.complete(Unit)
                return answer.await()
            }
        })
        model.review(draft, emptyList())
        val request = launch { model.loadPublicRating(BookLanguage.FR, BookFormat.BOOK) }
        started.await()
        model.retake()
        model.review(draft.copy(title = "Hyperion"), emptyList())
        answer.complete(rating)
        request.join()
        assertNull(model.communityRating)
    }
}

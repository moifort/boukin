package com.polyforms.shiori.shared

import java.io.IOException
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The ratings looked up: asked once, kept, and asked again after a failure. */
class CommunityRatingCacheTest {
    private val rating = CommunityRating(4.6, 3412, CommunityRating.Source.GOODREADS)

    private fun book(id: String, title: String, language: BookLanguage? = BookLanguage.FR) =
        Book(id = id, title = title, authors = listOf("Frank Herbert"), status = ReadingStatus.TO_READ, language = language)

    @Test
    fun `the hero and the book's page ask one question`() {
        val hero = NamedCommunityRatingKey.of(book("suggestion-1", "Dune"))
        assertEquals(hero, NamedCommunityRatingKey.of(book("book-1", " Dune ")))
        // A book that records no language is asked in French, as the lookup does.
        assertEquals(hero, NamedCommunityRatingKey.of(book("book-1", "Dune", language = null)))
        assertNotEquals(hero, NamedCommunityRatingKey.of(book("book-1", "Dune", BookLanguage.EN)))
        assertNotEquals(CommunityRatingAsk.of(book("a", "Dune")), CommunityRatingAsk.of(book("b", "Dune")))
    }

    @Test
    fun `lookups at once share one request and its answer is kept`() = runBlocking {
        val cache = CommunityRatingCache<String>()
        val calls = AtomicInteger(0)
        val gate = CompletableDeferred<Unit>()
        val answers = List(8) {
            async {
                cache.rating("dune") {
                    calls.incrementAndGet()
                    gate.await()
                    rating
                }
            }
        }
        gate.complete(Unit)

        assertEquals(List(8) { rating }, answers.awaitAll())
        assertEquals(rating, cache.rating("dune") { error("asked again") })
        assertEquals(1, calls.get())
    }

    @Test
    fun `a book nobody rated is not asked twice`() = runBlocking {
        val cache = CommunityRatingCache<String>()
        assertNull(cache.rating("unknown") { null })
        assertNull(cache.rating("unknown") { rating })
    }

    @Test
    fun `a lookup that failed is asked again`() = runBlocking {
        val cache = CommunityRatingCache<String>()
        val failure = runCatching { cache.rating("hyperion") { throw IOException("offline") } }.exceptionOrNull()
        assertTrue("$failure", failure is IOException)
        assertEquals(rating, cache.rating("hyperion") { rating })
    }

    @Test
    fun `a card that leaves does not lose the answer on its way`() = runBlocking {
        val cache = CommunityRatingCache<String>()
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()
        val card = launch {
            cache.rating("dune") {
                started.complete(Unit)
                gate.await()
                rating
            }
        }
        started.await()
        card.cancelAndJoin()
        gate.complete(Unit)

        assertEquals(rating, cache.rating("dune") { error("asked again") })
    }
}

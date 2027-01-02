package com.polyforms.boukin.features.search

import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.ReadingStatus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LibrarySearchIndexTest {
    private fun book(id: String) = Book(id = id, title = id, authors = listOf("Author"), status = ReadingStatus.READ)

    private fun client(answer: suspend () -> List<Book>) = object : LibrarySearchClient {
        override suspend fun index() = answer()
        override suspend fun covers(ids: List<String>) = emptyMap<String, String>()
    }

    private val LibrarySearchIndex.ids get() = entries.map { it.book.id }

    @Test
    fun `the next account asks for its own library`() = runTest {
        val released = CompletableDeferred<Unit>()
        var calls = 0
        val index = LibrarySearchIndex(
            client {
                calls += 1
                if (calls == 1) {
                    // An answer already on its way, which no cancellation calls back.
                    withContext(NonCancellable) { released.await() }
                    listOf(book("signed out"))
                } else {
                    listOf(book("next"))
                }
            },
            caching = false,
            scope = backgroundScope,
        )
        val signedOut = launch { index.refreshIfNeeded() }
        runCurrent()

        index.forget()
        val next = launch { index.refreshIfNeeded() }
        runCurrent()
        assertEquals(2, calls)
        next.join()
        assertEquals(listOf("next"), index.ids)

        released.complete(Unit)
        signedOut.join()
        assertEquals(listOf("next"), index.ids)
    }

    @Test
    fun `leaving the search keeps the library on its way`() = runTest {
        val released = CompletableDeferred<Unit>()
        var calls = 0
        val index = LibrarySearchIndex(
            client {
                calls += 1
                released.await()
                listOf(book("dune"))
            },
            caching = false,
            scope = backgroundScope,
        )
        val left = launch { index.refreshIfNeeded() }
        runCurrent()
        left.cancel()
        runCurrent()
        assertFalse(index.failed)

        val back = launch { index.refreshIfNeeded() }
        runCurrent()
        released.complete(Unit)
        back.join()
        assertTrue(index.isReady)
        assertEquals(1, calls)
    }
}

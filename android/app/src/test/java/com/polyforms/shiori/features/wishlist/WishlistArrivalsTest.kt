package com.polyforms.shiori.features.wishlist

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.ReleaseFormat
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.UnknownHostException

@OptIn(ExperimentalCoroutinesApi::class)
class WishlistArrivalsTest {
    private val draft = BookDraft("Station Eleven", listOf("Emily St. John Mandel"))
    private val other = BookDraft("Piranesi", listOf("Susanna Clarke"))
    private fun answer(draft: BookDraft, format: ReleaseFormat) = AwaitedEdition.pending(format, draft.copy(title = "${draft.title}, found"))

    @Test
    fun `a book shows while it is looked up, then as added, then leaves`() = runTest {
        val lookup = CompletableDeferred<Unit>()
        val hold = CompletableDeferred<Unit>()
        val arrivals = WishlistArrivals(hold = { hold.await() }) { draft, format ->
            lookup.await()
            answer(draft, format)
        }
        launch { arrivals.add(draft, ReleaseFormat.AUDIOBOOK, from = "scan") }
        runCurrent()
        assertEquals(listOf("scan" to false), arrivals.items.map { it.id to it.isDismissable })
        assertEquals(WishlistArrival.State.Searching, arrivals.items.single().state)

        lookup.complete(Unit)
        runCurrent()
        val state = arrivals.items.single().state as WishlistArrival.State.Added
        assertEquals("Station Eleven, found", state.edition.cover.title)
        assertTrue(arrivals.items.single().isDismissable)

        hold.complete(Unit)
        runCurrent()
        assertTrue(arrivals.items.isEmpty())
    }

    @Test
    fun `a request that failed stays and is sent again`() = runTest {
        var answers = false
        var calls = 0
        val arrivals = WishlistArrivals(hold = {}) { draft, format ->
            calls += 1
            if (!answers) throw UnknownHostException()
            answer(draft, format)
        }
        arrivals.add(draft, ReleaseFormat.BOOK)
        assertEquals(WishlistArrival.State.Failed, arrivals.items.single().state)
        // The cover says it: no alert over whatever the reader does now.
        assertNull(arrivals.retryError)

        val id = arrivals.items.single().id
        arrivals.retry(id)
        assertEquals(WishlistArrival.State.Failed, arrivals.items.single().state)
        assertNotNull(arrivals.retryError)

        answers = true
        arrivals.retry(id)
        assertTrue(arrivals.items.isEmpty())
        assertNull(arrivals.retryError)
        assertEquals(3, calls)
    }

    @Test
    fun `a failed one is swiped away and the others stay`() = runTest {
        val arrivals = WishlistArrivals { _, _ -> throw UnknownHostException() }
        arrivals.add(draft, ReleaseFormat.BOOK)
        arrivals.add(draft, ReleaseFormat.AUDIOBOOK)
        assertEquals(listOf(ReleaseFormat.AUDIOBOOK, ReleaseFormat.BOOK), arrivals.items.map { it.format })
        arrivals.dismiss(arrivals.items[0].id)
        assertEquals(listOf(ReleaseFormat.BOOK), arrivals.items.map { it.format })
    }

    @Test
    fun `the same book asked twice is sent once`() = runTest {
        val lookup = CompletableDeferred<Unit>()
        var calls = 0
        val arrivals = WishlistArrivals(hold = {}) { draft, format ->
            calls += 1
            lookup.await()
            answer(draft, format)
        }
        launch { arrivals.add(draft, ReleaseFormat.BOOK) }
        runCurrent()
        var shown = false
        arrivals.add(draft, ReleaseFormat.BOOK) { shown = true }
        assertTrue(shown)
        assertEquals(1, arrivals.items.size)
        lookup.complete(Unit)
        runCurrent()
        assertEquals(1, calls)
    }

    @Test
    fun `one that lands comes in front of those still looked up`() = runTest {
        val slow = CompletableDeferred<Unit>()
        val hold = CompletableDeferred<Unit>()
        val arrivals = WishlistArrivals(hold = { hold.await() }) { draft, format ->
            if (draft.title == "Piranesi") slow.await()
            answer(draft, format)
        }
        launch { arrivals.add(other, ReleaseFormat.BOOK) }
        runCurrent()
        launch { arrivals.add(draft, ReleaseFormat.BOOK) }
        runCurrent()
        assertEquals(listOf("Station Eleven", "Piranesi"), arrivals.items.map { it.draft.title })

        // The second lands during the first's turn: behind it, not gone.
        slow.complete(Unit)
        runCurrent()
        assertTrue(arrivals.items.all { it.state.isAdded })
        assertEquals(listOf("Station Eleven", "Piranesi"), arrivals.items.map { it.draft.title })

        hold.complete(Unit)
        runCurrent()
        assertTrue(arrivals.items.isEmpty())
    }
}

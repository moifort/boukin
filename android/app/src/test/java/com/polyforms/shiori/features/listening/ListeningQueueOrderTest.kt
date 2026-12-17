package com.polyforms.shiori.features.listening

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ListeningQueueOrderTest {
    private fun store() = ListeningQueueOrder(KeyValueStore.InMemory())

    private fun entry(asin: String, underWay: Boolean) = ListeningQueueEntry(
        ListeningTitle(asin, asin, null, null, "book-$asin"),
        heard = if (underWay) 10 else null,
        isUnderWay = underWay,
    )

    @Test
    fun `the server's order stands until the reader orders the queue`() {
        val entries = listOf(entry("A", true), entry("B", false))
        assertEquals(listOf("A", "B"), store().applied(entries).map { it.id })
    }

    @Test
    fun `the order dragged holds, the pile's part included`() {
        val order = store()
        order.save(listOf(entry("C", false), entry("A", true), entry("B", false)))
        val answered = listOf(entry("A", true), entry("B", false), entry("C", false))
        assertEquals(listOf("C", "A", "B"), order.applied(answered).map { it.id })
    }

    @Test
    fun `a title taken up since comes first, one shelved since comes last`() {
        val order = store()
        order.save(listOf(entry("A", true), entry("B", false)))
        val answered = listOf(entry("N", true), entry("A", true), entry("B", false), entry("P", false))
        assertEquals(listOf("N", "A", "B", "P"), order.applied(answered).map { it.id })
    }

    @Test
    fun `a title played next goes first`() {
        val order = store()
        order.save(listOf(entry("A", true), entry("B", false)))
        order.putFirst("B")
        assertEquals(listOf("B", "A"), order.saved)
    }

    @Test
    fun `En cours is sent alone, the pile's titles left out`() {
        val entries = listOf(entry("A", true), entry("P", false), entry("B", true), entry("Q", false))
        assertEquals(listOf("A", "B"), ListeningQueueOrder.readingPart(entries).map { it.id })
        assertTrue(ListeningQueueOrder.readingPart(listOf(entry("Q", false))).isEmpty())
    }

    @Test
    fun `an order the server has not taken waits to be sent`() {
        val order = store()
        order.setPending(listOf("book-A"))
        assertEquals(listOf("book-A"), order.pending)
        order.setPending(null)
        assertNull(order.pending)
    }
}

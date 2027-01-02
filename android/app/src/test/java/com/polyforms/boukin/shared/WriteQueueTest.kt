package com.polyforms.boukin.shared

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class WriteQueueTest {
    @Test
    fun `the writes of one book leave in the order they were made`() = runTest {
        val queue = WriteQueue(this)
        val calls = mutableListOf<String>()
        val wish = queue.send("dune") { delay(100); calls += "wish"; true }
        val undo = queue.send("dune", undoes = true) { calls += "undo"; true }

        assertFalse(queue.isRefused(wish, "dune"))
        assertFalse(queue.isRefused(undo, "dune"))
        assertEquals(listOf("wish", "undo"), calls)
        assertFalse(queue.isBusy("dune"))
    }

    @Test
    fun `a refused write leaves nothing to take back`() = runTest {
        val queue = WriteQueue(this)
        var isUndoSent = false
        queue.send("dune") { false }
        val undo = queue.send("dune", undoes = true) { isUndoSent = true; true }

        assertFalse(queue.isRefused(undo, "dune"))
        assertFalse(isUndoSent)
    }

    @Test
    fun `a refusal goes back unless a later choice stands over it`() = runTest {
        val queue = WriteQueue(this)
        val first = queue.send("dune") { false }
        val second = queue.send("dune") { false }

        assertFalse(queue.isRefused(first, "dune"))
        assertTrue(queue.isRefused(second, "dune"))
    }
}

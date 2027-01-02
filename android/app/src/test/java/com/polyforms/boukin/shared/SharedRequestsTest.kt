package com.polyforms.boukin.shared

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class SharedRequestsTest {
    private fun withShared(block: suspend CoroutineScope.(SharedRequests) -> Unit) = runBlocking {
        val requestScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        try {
            block(SharedRequests(requestScope))
        } finally {
            requestScope.cancel()
        }
    }

    @Test
    fun `the same request asked at once goes out once`() = withShared { shared ->
        val calls = AtomicInteger(0)
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()

        val first = async {
            shared.run("Discovery book") {
                calls.incrementAndGet()
                started.complete(Unit)
                gate.await()
                42
            }
        }
        started.await()
        val second = async(start = CoroutineStart.UNDISPATCHED) {
            shared.run("Discovery book") {
                calls.incrementAndGet()
                99
            }
        }
        gate.complete(Unit)

        assertEquals(42, first.await())
        assertEquals(42, second.await())
        assertEquals(1, calls.get())
    }

    // Asked before a write, it may answer from before it.
    @Test
    fun `a request asked after a write joins none on its way`() = withShared { shared ->
        val calls = java.util.Collections.synchronizedList(mutableListOf<String>())
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()
        val before = async {
            shared.run("Wishlist") {
                calls += "before"
                started.complete(Unit)
                gate.await()
                1
            }
        }
        started.await()
        shared.startAfresh()
        val after = shared.run("Wishlist") {
            calls += "after"
            2
        }
        gate.complete(Unit)

        assertEquals(2, after)
        assertEquals(1, before.await())
        assertEquals(listOf("before", "after"), calls.toList())
    }

    @Test
    fun `different requests go out apart`() = withShared { shared ->
        val firstStarted = CompletableDeferred<Unit>()
        val secondStarted = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()

        val first = async {
            shared.run("Discovery book") {
                firstStarted.complete(Unit)
                release.await()
                1
            }
        }
        val second = async {
            shared.run("Discovery audiobook") {
                secondStarted.complete(Unit)
                release.await()
                2
            }
        }
        firstStarted.await()
        secondStarted.await()
        release.complete(Unit)

        assertEquals(1, first.await())
        assertEquals(2, second.await())
    }

    @Test
    fun `an answer is never kept once it came back`() = withShared { shared ->
        val calls = AtomicInteger(0)

        val first = shared.run("Discovery book") { calls.incrementAndGet() }
        val second = shared.run("Discovery book") { calls.incrementAndGet() }

        assertEquals(1, first)
        assertEquals(2, second)
        assertEquals(2, calls.get())
    }

    @Test
    fun `a failure reaches everyone sharing it and is not kept for the retry`() = withShared { shared ->
        val calls = AtomicInteger(0)
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()

        val first = async {
            runCatching {
                shared.run("k") {
                    calls.incrementAndGet()
                    started.complete(Unit)
                    gate.await()
                    throw IllegalStateException("boom")
                }
            }
        }
        started.await()
        val second = async(start = CoroutineStart.UNDISPATCHED) {
            runCatching {
                shared.run("k") {
                    calls.incrementAndGet()
                    "unexpected"
                }
            }
        }
        gate.complete(Unit)

        assertTrue(first.await().isFailure)
        assertTrue(second.await().isFailure)
        assertEquals(1, calls.get())

        val retried = shared.run("k") {
            calls.incrementAndGet()
            "recovered"
        }
        assertEquals("recovered", retried)
        assertEquals(2, calls.get())
    }

    @Test
    fun `a caller leaving does not call it off for the others`() = withShared { shared ->
        val calls = AtomicInteger(0)
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()

        val leaving = async {
            shared.run("k") {
                calls.incrementAndGet()
                started.complete(Unit)
                gate.await()
                7
            }
        }
        started.await()
        val staying = async(start = CoroutineStart.UNDISPATCHED) {
            shared.run("k") {
                calls.incrementAndGet()
                99
            }
        }
        leaving.cancel()
        gate.complete(Unit)

        assertEquals(7, staying.await())
        assertEquals(1, calls.get())
        assertTrue(runCatching { leaving.await() }.exceptionOrNull() is CancellationException)
    }

    @Test
    fun `everyone leaving calls it off and the next caller starts afresh`() = withShared { shared ->
        val started = CompletableDeferred<Unit>()
        val cancelled = CompletableDeferred<Unit>()
        val finished = AtomicBoolean(false)

        val only = launch {
            shared.run("k") {
                try {
                    started.complete(Unit)
                    CompletableDeferred<Unit>().await()
                    finished.set(true)
                    7
                } finally {
                    cancelled.complete(Unit)
                }
            }
        }
        started.await()
        only.cancel()
        only.join()
        cancelled.await()

        assertFalse(finished.get())
        assertEquals(8, shared.run("k") { 8 })
    }
}

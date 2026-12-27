package com.polyforms.shiori.shared

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.ensureActive

/**
 * The writes of one book, sent one after the other: a choice, taken back while it was still on its
 * way, then another, reach the server in the order they were made, while the button says the last
 * one at once. `scope` outlives the page the choice was made on: closing it never drops a write.
 */
class WriteQueue(private val scope: CoroutineScope) {
    private val last = mutableMapOf<String, Deferred<Boolean>>()

    /**
     * `undoes` takes back the write before it: refused, that one left nothing to take back, and
     * nothing is sent. `write` asks the server, and says whether it took it.
     */
    fun send(key: String, undoes: Boolean = false, write: suspend () -> Boolean): Deferred<Boolean> {
        val previous = last[key]
        val sent = scope.async {
            if (previous != null && !previous.await() && undoes) return@async true
            try {
                write()
            } catch (cancelled: CancellationException) {
                // The view that asked is gone, not this queue: the write counts as refused.
                ensureActive()
                false
            }
        }
        last[key] = sent
        return sent
    }

    fun isBusy(key: String): Boolean = key in last

    /**
     * Waits for the write. Says whether the button must go back to what it said before: refused,
     * with no later choice standing over it.
     */
    suspend fun isRefused(sent: Deferred<Boolean>, key: String): Boolean {
        val accepted = sent.await()
        if (last[key] !== sent) return false
        last.remove(key)
        return !accepted
    }
}

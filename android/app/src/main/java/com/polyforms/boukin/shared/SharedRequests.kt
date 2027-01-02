package com.polyforms.boukin.shared

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.ensureActive
import kotlin.coroutines.coroutineContext

/**
 * Identical requests asked while one is on its way share its answer rather than each going to the
 * server. Only requests in flight are shared: one asked after the answer came back (or failed) goes
 * to the server again, so nothing is ever served stale. A caller whose coroutine is cancelled gets
 * a cancellation; the request itself is called off only once every caller sharing it has gone.
 */
class SharedRequests(
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
) {
    private class Entry(
        var deferred: Deferred<Any?>? = null,
        var waiters: Int = 1,
    )

    private val lock = Any()
    private val running = mutableMapOf<Any, Entry>()

    @Suppress("UNCHECKED_CAST")
    suspend fun <T> run(key: Any, request: suspend () -> T): T {
        coroutineContext.ensureActive()
        val entry = synchronized(lock) {
            running[key]?.also { it.waiters += 1 } ?: Entry().also { started ->
                started.deferred = scope.async(start = CoroutineStart.LAZY) {
                    try {
                        request()
                    } finally {
                        finish(key, started)
                    }
                }
                running[key] = started
            }
        }
        val deferred = entry.deferred ?: throw CancellationException()
        try {
            val value = deferred.await()
            // Called off while others still waited: the answer is theirs.
            coroutineContext.ensureActive()
            return value as T
        } catch (cancelled: CancellationException) {
            leave(key, entry)
            throw cancelled
        }
    }

    /**
     * A write landed: a request on its way may answer from before it, so the next one asked goes
     * to the server. Those already waiting keep theirs.
     */
    fun startAfresh() {
        synchronized(lock) { running.clear() }
    }

    /** One caller fewer: the last one gone calls the request off, and a caller arriving after starts afresh. */
    private fun leave(key: Any, entry: Entry) {
        val abandoned = synchronized(lock) {
            entry.waiters -= 1
            if (entry.waiters > 0) {
                false
            } else {
                if (running[key] === entry) running.remove(key)
                true
            }
        }
        if (abandoned) entry.deferred?.cancel()
    }

    private fun finish(key: Any, entry: Entry) {
        synchronized(lock) {
            if (running[key] === entry) running.remove(key)
        }
    }
}

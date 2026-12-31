package com.polyforms.shiori.features.search

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.DataChanges
import com.polyforms.shiori.shared.InstantSerializer
import com.polyforms.shiori.shared.SnapshotCache
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant

/** What the search reads: the whole library, and covers by book. */
interface LibrarySearchClient {
    suspend fun index(): List<Book>
    suspend fun covers(ids: List<String>): Map<String, String>

    companion object {
        val live: LibrarySearchClient = object : LibrarySearchClient {
            override suspend fun index() = SearchApi.index()
            override suspend fun covers(ids: List<String>) = SearchApi.covers(ids)
        }
    }
}

/**
 * The library kept on the phone for the search: read from disk at once, refreshed hourly. `scope`
 * outlives the page: closing the search never drops the library on its way.
 */
class LibrarySearchIndex(
    private val client: LibrarySearchClient,
    caching: Boolean = true,
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Main),
    private val now: () -> Instant = { Instant.now() },
) {
    @Serializable
    data class Stored(val books: List<Book>, @Serializable(InstantSerializer::class) val fetchedAt: Instant)

    var entries by mutableStateOf<List<SearchEntry>>(emptyList())
        private set
    var isReady by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set

    private val cache = if (caching) SnapshotCache("library-search", 1, Stored.serializer()) else null
    private var fetchedAt: Instant? = null
    private var stale = false
    private var refreshing: Job? = null
    /** Bumped by [forget]: an answer for the account signed out is dropped. */
    private var generation = 0

    init {
        scope.launch { DataChanges.notices.collect { stale = true } }
    }

    suspend fun loadFromDisk() {
        if (isReady) return
        val asked = generation
        val stored = withContext(Dispatchers.IO) { cache?.read() } ?: return
        if (!isReady && asked == generation) take(stored.books, stored.fetchedAt)
    }

    suspend fun refreshIfNeeded() {
        val old = fetchedAt?.let { Duration.between(it, now()).seconds > FRESH_FOR_SECONDS } ?: true
        if (isReady && !stale && !old) return
        refreshing?.let { return it.join() }
        val asked = generation
        // Lazy: it must not end before it is kept.
        val task = scope.launch(start = CoroutineStart.LAZY) {
            refresh(asked)
            // After a `forget`, the one under way is the next account's.
            if (asked == generation) refreshing = null
        }
        refreshing = task
        task.join()
    }

    /** Whoever signs in next must not search this account's books, nor wait for its answer. */
    fun forget() {
        refreshing?.cancel()
        refreshing = null
        generation += 1
        entries = emptyList()
        isReady = false
        failed = false
        fetchedAt = null
        stale = false
    }

    private suspend fun refresh(asked: Int) {
        stale = false
        try {
            val books = client.index()
            if (asked != generation) return
            val fetched = now()
            if (!take(books, fetched)) return
            failed = false
            withContext(Dispatchers.IO) { cache?.write(Stored(books, fetched)) }
        } catch (error: Exception) {
            if (asked != generation) return
            stale = true
            if (!isReady) failed = true
        }
    }

    /** Whether the books were taken: not when the account signed out while they were prepared. */
    private suspend fun take(books: List<Book>, at: Instant): Boolean {
        val asked = generation
        val built = withContext(Dispatchers.Default) { books.map(::SearchEntry) }
        if (asked != generation) return false
        entries = built
        fetchedAt = at
        isReady = true
        return true
    }

    companion object {
        private const val FRESH_FOR_SECONDS = 60L * 60
        val shared by lazy { LibrarySearchIndex(LibrarySearchClient.live) }
    }
}

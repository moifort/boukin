package com.polyforms.boukin.features.friends

import com.polyforms.boukin.shared.SnapshotCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.reportError

/**
 * A friend's paged shelf — their books or their sagas — with the long press that takes a row onto
 * the reader's own. The query the rows were asked under is kept: until the answer for a new one
 * arrives, the rows of the last would be cut the new way, so the page shows a spinner instead —
 * unless that query's first page is on disk: each query keeps the first page it showed last, drawn
 * at once and refreshed silently.
 *
 * @param snapshot the name the first pages are kept under, per query; null keeps none (tests, previews).
 * @param serializer how a row is kept on disk, with `snapshot`.
 * @param query the query the page opens on, whose snapshot is read now so the first frame carries it.
 */
class FriendShelfListModel<Row>(
    private val idOf: (Row) -> String,
    private val owning: (Row) -> Row,
    private val snapshot: String? = null,
    private val serializer: KSerializer<Row>? = null,
    query: String? = null,
) {
    var rows by mutableStateOf<List<Row>>(emptyList())
        private set
    var hasMore by mutableStateOf(false)
        private set

    /** The query the rows on screen answer; null before the first answer. */
    var loadedQuery by mutableStateOf<String?>(null)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var loadMoreFailed by mutableStateOf(false)
        private set

    /** The rows being taken onto the reader's shelf. */
    var adding by mutableStateOf<Set<String>>(emptySet())
        private set

    /** A take that failed, said in an alert. */
    var addFailed by mutableStateOf<String?>(null)

    /** Bumped whenever the rows move, so a reload never lands over a change made while it was asked. */
    private var revision = 0

    /** Marks the latest reload: an earlier one never lands over it. */
    private var reloads = 0

    /** The reloads drawn: a first page asked before one is older than it. */
    private var reloadsLanded = 0

    init {
        if (query != null) restore(query)
    }

    @Serializable
    private class Page<T>(val rows: List<T>, val hasMore: Boolean)

    private fun cache(query: String): SnapshotCache<Page<Row>>? {
        val name = snapshot ?: return null
        val row = serializer ?: return null
        return SnapshotCache("$name-$query", 1, Page.serializer(row))
    }

    /** Draws the query's last first page, if it is on disk. */
    private fun restore(query: String) {
        val page = cache(query)?.read() ?: return
        rows = page.rows
        hasMore = page.hasMore
        loadedQuery = query
    }

    /**
     * The first page of a new query. A cancellation — the reader switched view again — says
     * nothing. Over rows already drawn for the query, a failure says nothing either: it is still
     * reported.
     */
    private var fetchedQuery: String? = null

    suspend fun loadOnAppear(query: String, fetch: suspend (String?) -> Pair<List<Row>, Boolean>) {
        if (fetchedQuery != query || loadedQuery != query) load(query, fetch)
    }

    suspend fun load(query: String, fetch: suspend (String?) -> Pair<List<Row>, Boolean>) {
        if (loadedQuery != query) restore(query)
        errorMessage = null
        loadMoreFailed = false
        val landed = reloadsLanded
        try {
            val (page, more) = fetch(null)
            fetchedQuery = query
            if (loadedQuery == query && landed != reloadsLanded) return
            rows = page
            hasMore = more
            loadedQuery = query
            revision += 1
            cache(query)?.let { cache -> withContext(Dispatchers.IO) { cache.write(Page(page, more)) } }
        } catch (error: Throwable) {
            if (!isCancellation(error)) {
                val message = reportError(error)
                if (loadedQuery != query) errorMessage = message
            }
        }
    }

    /**
     * The rows on screen read again after a change, as deep as they were loaded: the reader stays
     * where they are. Asked again when the rows moved meanwhile — a page appended, a book taken —,
     * left to the latest reload when another started, and a failure keeps what is drawn.
     */
    suspend fun reload(query: String, fetch: suspend (String?) -> Pair<List<Row>, Boolean>) {
        reloads += 1
        val mine = reloads
        try {
            while (loadedQuery == query && mine == reloads) {
                val asked = revision
                val depth = rows.size
                val (first, firstMore) = fetch(null)
                var fresh = first
                var more = firstMore
                while (more && fresh.size < depth) {
                    val last = fresh.lastOrNull() ?: break
                    val (page, next) = fetch(idOf(last))
                    val known = fresh.map(idOf).toSet()
                    val added = page.filter { idOf(it) !in known }
                    more = next
                    // A page that brings nothing new would be asked for ever.
                    if (added.isEmpty()) break
                    fresh = fresh + added
                }
                if (loadedQuery != query || mine != reloads) return
                if (asked != revision) continue
                rows = fresh
                hasMore = more
                loadMoreFailed = false
                revision += 1
                reloadsLanded += 1
                cache(query)?.let { cache -> withContext(Dispatchers.IO) { cache.write(Page(first, firstMore)) } }
                return
            }
        } catch (error: Throwable) {
            if (!isCancellation(error)) reportError(error)
        }
    }

    /** The next page, appended; a row the server sends twice is kept once. */
    suspend fun loadMore(fetch: suspend (String?) -> Pair<List<Row>, Boolean>) {
        loadMoreFailed = false
        try {
            val (page, more) = fetch(rows.lastOrNull()?.let(idOf))
            val known = rows.map(idOf).toSet()
            rows = rows + page.filter { idOf(it) !in known }
            hasMore = more
            revision += 1
        } catch (error: Throwable) {
            if (!isCancellation(error)) {
                reportError(error)
                loadMoreFailed = true
            }
        }
    }

    /** Takes a row onto the reader's shelf; the row then says it is theirs. */
    suspend fun take(rowId: String, add: suspend () -> Unit) {
        adding = adding + rowId
        try {
            add()
            markOwned(rowId)
        } catch (error: Throwable) {
            if (!isCancellation(error)) addFailed = reportError(error)
        }
        adding = adding - rowId
    }

    fun markOwned(rowId: String) {
        rows = rows.map { if (idOf(it) == rowId) owning(it) else it }
        revision += 1
    }
}

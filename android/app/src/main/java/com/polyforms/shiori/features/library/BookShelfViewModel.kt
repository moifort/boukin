package com.polyforms.shiori.features.library

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.ListSection
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

/**
 * Owns "Livres", the one page every shelf of books opens on — the whole library, the books read, the
 * pile, the favourites, the books given up on — loaded by pages, narrowed by its menu (one status,
 * the favourites) and its genre pills. It opens on the snapshot of its last visit, refreshed
 * silently underneath.
 */
class BookShelfViewModel(
    private val client: LibraryClient,
    private val scope: CoroutineScope,
    view: ShelvesView = ShelvesView(),
    status: ReadingStatus? = null,
    favorite: Boolean = false,
    formats: List<BookFormat> = emptyList(),
    genres: List<BookGenre> = emptyList(),
    private val caching: Boolean = true,
) {
    @Serializable
    data class Snapshot(val books: List<Book>, val formats: List<BookFormat>, val genres: List<BookGenre> = emptyList())

    var query by mutableStateOf(ShelfQuery(view, status, favorite))
        private set
    var books by mutableStateOf<List<Book>>(emptyList())
        private set
    var isLoading by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)
    var hasMore by mutableStateOf(false)
        private set
    var loadMoreFailed by mutableStateOf(false)
        private set
    var formats by mutableStateOf(formats)
        private set

    /**
     * The genres the library holds, in the order of its genre tiles: the pills. Handed by the
     * opener, else asked once of the library's shelves.
     */
    var genres by mutableStateOf(genres)
        private set
    private var isLoadingMore = false
    private var loaded = false
    private var generation = 0
    private var reloadJob: Job? = null

    private val pageSize = 140
    private val prefetchThreshold = 42

    /** The format pills, shown only when there are two to choose from. */
    val shownFormats: List<BookFormat> get() = if (formats.size > 1) formats else emptyList()

    /** The genre pills, shown only when there are two to choose from. */
    val shownGenres: List<BookGenre> get() = if (genres.size > 1) genres else emptyList()

    /** The page's title: "Coups de cœur" while the favourites are kept, "Livres" otherwise. */
    val title: String get() = (if (query.favorite) BookShelf.LOVED else BookShelf.ALL).title

    /** The books under the month each was shelved in; the favourites under their year. */
    val sections: List<ListSection<Book>>
        get() = if (query.favorite) ListSection.byYear(books) { it.shelvedAt } else ListSection.byMonth(books) { it.shelvedAt }

    init {
        cache(query)?.read()?.let(::show)
    }

    private fun cache(query: ShelfQuery) = if (!caching) {
        null
    } else {
        val status = query.status?.name?.lowercase() ?: "any"
        val favorite = if (query.favorite) "loved" else "all"
        SnapshotCache("book-shelf-$favorite-${query.view.cacheKey}-$status", 3, Snapshot.serializer())
    }

    private fun show(snapshot: Snapshot) {
        books = snapshot.books
        if (formats.isEmpty()) formats = snapshot.formats
        if (genres.isEmpty()) genres = snapshot.genres
    }

    fun select(status: ReadingStatus?) {
        if (query.status == status) return
        query = query.copy(status = status)
        scheduleReload()
    }

    fun select(favorite: Boolean) {
        if (query.favorite == favorite) return
        query = query.copy(favorite = favorite)
        scheduleReload()
    }

    /** A genre pill; null is "Tout". */
    fun select(genre: BookGenre?) {
        if (query.view.genre == genre) return
        query = query.copy(view = query.view.copy(genre = genre))
        scheduleReload()
    }

    fun select(format: BookFormat?) {
        if (query.view.format == format) return
        query = query.copy(view = query.view.copy(format = format))
        scheduleReload()
    }

    private fun scheduleReload() {
        reloadJob?.cancel()
        generation += 1
        hasMore = false
        loaded = false
        cache(query)?.read()?.let(::show)
        reloadJob = scope.launch { load() }
    }

    suspend fun loadOnAppear() {
        if (loaded || isLoading) return
        coroutineScope {
            launch { loadGenres() }
            load()
        }
    }

    /** The pills of a page no opener handed them to: the library's genres, under the format chosen, asked once. */
    private suspend fun loadGenres() {
        if (genres.isNotEmpty()) return
        try {
            genres = client.shelves(ShelvesView(format = query.view.format)).genres.map { it.genre }
        } catch (error: Exception) {
            if (!isCancellation(error)) reportError(error)
        }
    }

    suspend fun load(keepingDepth: Boolean = false) {
        generation += 1
        val requested = generation
        val wanted = if (keepingDepth) maxOf(books.size, pageSize) else pageSize
        val asked = query
        isLoading = true
        errorMessage = null
        isLoadingMore = false
        loadMoreFailed = false
        try {
            coroutineScope {
                val fetched = mutableListOf<Book>()
                var more = true
                while (more && fetched.size < wanted) {
                    val page = client.shelf(asked, minOf(wanted - fetched.size, 200), fetched.lastOrNull()?.id)
                    if (requested != generation) return@coroutineScope
                    fetched += page.books
                    more = page.hasMore && page.books.isNotEmpty()
                }
                if (requested != generation) return@coroutineScope
                books = fetched
                hasMore = more
                if (formats.isEmpty() && asked.view.format == null) formats = BookFormat.entries.filter { f -> fetched.any { it.format == f } }
                loaded = true
                cache(asked)?.let { cache ->
                    val snapshot = Snapshot(fetched.take(pageSize), formats, genres)
                    scope.launch(Dispatchers.IO) { cache.write(snapshot) }
                }
            }
        } catch (error: Exception) {
            if (requested == generation && !isCancellation(error)) errorMessage = reportError(error)
        } finally {
            if (requested == generation) isLoading = false
        }
    }

    suspend fun loadMore() {
        val last = books.lastOrNull()
        if (!hasMore || isLoadingMore || last == null) return
        val requested = generation
        isLoadingMore = true
        loadMoreFailed = false
        try {
            val page = client.shelf(query, pageSize, last.id)
            if (requested != generation) return
            books = books + page.books
            hasMore = page.hasMore
            if (query.view.format == null) {
                val added = BookFormat.entries.filter { f -> f !in formats && page.books.any { it.format == f } }
                if (added.isNotEmpty()) formats = formats + added
            }
        } catch (error: Exception) {
            if (isCancellation(error) || requested != generation) return
            loadMoreFailed = true
            errorMessage = reportError(error)
        } finally {
            if (requested == generation) isLoadingMore = false
        }
    }

    fun prefetchIfNeeded(bookId: String) {
        if (!hasMore || isLoadingMore) return
        val index = books.indexOfFirst { it.id == bookId }
        if (index >= 0 && books.size - index <= prefetchThreshold) scope.launch { loadMore() }
    }
}

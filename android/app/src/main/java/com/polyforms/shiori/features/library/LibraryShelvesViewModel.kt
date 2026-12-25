package com.polyforms.shiori.features.library

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** The Library's first page: the rails and the format pills that narrow them. */
class LibraryShelvesViewModel(
    private val client: LibraryClient,
    private val scope: CoroutineScope,
    private val caching: Boolean = true,
) {
    var view by mutableStateOf(ShelvesView())
        private set
    var shelves by mutableStateOf(LibraryShelves())
        private set

    /** The view the rails drawn are those of: it follows the pill once that pill's rails are there, from its snapshot or from the server. */
    var shownView by mutableStateOf(ShelvesView())
        private set

    /** A pill is chosen whose rails have not arrived: those drawn are still the pill's before. */
    val isSwitching: Boolean get() = shownView != view
    var isLoading by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var formats by mutableStateOf<List<BookFormat>>(emptyList())
        private set
    private var loaded = false
    private var generation = 0

    init {
        cache(view)?.read()?.let {
            shelves = it
            formats = it.formats
        }
    }

    private fun cache(view: ShelvesView) =
        if (caching) SnapshotCache("library-shelves-${view.cacheKey}", 2, LibraryShelves.serializer()) else null

    suspend fun select(format: BookFormat?) {
        if (view.format == format) return
        view = view.copy(format = format)
        switchView()
    }

    private suspend fun switchView() {
        cache(view)?.read()?.let {
            shelves = it
            shownView = view
        }
        load()
    }

    suspend fun loadOnAppear() {
        if (loaded || isLoading) return
        load()
    }

    suspend fun load() {
        generation += 1
        val requested = generation
        val asked = view
        isLoading = true
        errorMessage = null
        try {
            val fetched = client.shelves(asked)
            if (requested != generation) return
            shelves = fetched
            shownView = asked
            if (asked.format == null || formats.isEmpty()) formats = fetched.formats
            loaded = true
            cache(asked)?.let { cache -> scope.launch(Dispatchers.IO) { cache.write(fetched) } }
        } catch (error: Exception) {
            if (requested != generation || isCancellation(error)) return
            if (isSwitching) {
                // Nothing came for the pill: it goes back to the rails drawn, which are whole, rather
                // than leave them dimmed under it.
                reportError(error)
                view = shownView
                return
            }
            errorMessage = reportError(error)
        } finally {
            if (requested == generation) isLoading = false
        }
    }
}

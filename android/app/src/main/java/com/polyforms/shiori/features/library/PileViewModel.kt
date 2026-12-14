package com.polyforms.shiori.features.library

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** The pile to read, cut into what to finish, what is recommended, what is awarded… */
class PileViewModel(private val client: LibraryClient, private val scope: CoroutineScope, view: ShelvesView = ShelvesView(), private val caching: Boolean = true) {
    private val openedGenre = view.genre

    var view by mutableStateOf(view)
        private set
    var pile by mutableStateOf(cache(view)?.read() ?: Pile())
        private set
    var isLoading by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var genres by mutableStateOf(pile.genres)
        private set

    /**
     * The genre the sections on screen were cut for. It trails the pill by the time the server takes
     * when that pill was never shown before: the page then dims the sections it still holds rather
     * than pass them off as the new genre's, and replaces them in one beat when the answer comes.
     */
    var shownGenre by mutableStateOf(view.genre)
        private set
    val isSwitching: Boolean get() = shownGenre != view.genre

    /** The view the sections on screen answer, for what the screen narrows beside them — "Séries à continuer" — to change in the same beat. */
    val shownView: ShelvesView get() = view.copy(genre = shownGenre)
    private var loaded = false
    private var generation = 0

    val shownGenres: List<BookGenre> get() = if (openedGenre == null && genres.size > 1) genres else emptyList()

    private fun cache(view: ShelvesView) = if (caching) SnapshotCache("pile-${view.cacheKey}", 2, Pile.serializer()) else null

    suspend fun select(genre: BookGenre?) {
        if (view.genre == genre) return
        view = view.copy(genre = genre)
        cache(view)?.read()?.let {
            pile = it
            shownGenre = genre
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
            val fetched = client.pile(asked)
            if (requested != generation) return
            pile = fetched
            shownGenre = asked.genre
            if (asked.genre == openedGenre || genres.isEmpty()) genres = fetched.genres
            loaded = true
            cache(asked)?.let { cache -> scope.launch(Dispatchers.IO) { cache.write(fetched) } }
        } catch (error: Exception) {
            if (requested != generation || isCancellation(error)) return
            // The pill goes back to the genre still on screen: its sections must not stay dimmed
            // under a pill nothing answered.
            if (isSwitching) {
                view = view.copy(genre = shownGenre)
                reportError(error)
                return
            }
            errorMessage = reportError(error)
        } finally {
            if (requested == generation) isLoading = false
        }
    }
}

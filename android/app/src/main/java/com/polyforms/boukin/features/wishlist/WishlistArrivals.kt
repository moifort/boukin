package com.polyforms.boukin.features.wishlist

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.AwaitedApi
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.reportError
import kotlinx.coroutines.delay

/**
 * A book on its way onto the wishlist: awaited from a scan's review, while the server looks its
 * edition up on the web.
 */
data class WishlistArrival(
    val draft: BookDraft,
    val format: ReleaseFormat,
    /** What is drawn until the server answers: the scanned cover. */
    val edition: AwaitedEdition,
    val state: State = State.Searching,
    /** The scan's own when one sent it: its cover stays in place. */
    val id: String = edition.id,
) {
    sealed interface State {
        data object Searching : State

        /** The request did not go through: a tap sends it again. */
        data object Failed : State

        /** On the list: a tap opens it, until the cover leaves. */
        data class Added(val edition: AwaitedEdition) : State

        val isAdded: Boolean get() = this is Added
    }

    /** Whether a swipe takes the cover away: not while the request is out. */
    val isDismissable: Boolean get() = state != State.Searching

    /** The same book asked for in the same format: a second tap while the scan slides away, or the cover scanned again. */
    fun isSame(other: WishlistArrival): Boolean =
        format == other.format && draft.title == other.draft.title && draft.authors == other.draft.authors &&
            draft.series?.volume == other.draft.series?.volume

    companion object {
        fun of(draft: BookDraft, format: ReleaseFormat, scan: String? = null): WishlistArrival {
            val edition = AwaitedEdition.pending(format, draft)
            return WishlistArrival(draft, format, edition, id = scan ?: edition.id)
        }
    }
}

/**
 * The books awaited from a scan, from the moment it closes until the wishlist holds them. The lookup
 * may take fifteen seconds, and without them nothing said a book was coming, nor that it never came.
 * Owned by the signed-in root: any tab shows them, and the next account never sees the last one's.
 */
@Stable
class WishlistArrivals(
    /** How long one that made it stays, to be read and tapped. */
    private val hold: suspend () -> Unit = { delay(6_000) },
    private val request: suspend (BookDraft, ReleaseFormat) -> AwaitedEdition = { draft, format ->
        AwaitedApi.awaitScanned(draft, format, Wish.Origin.SCAN)
    },
) {
    private var isHolding = false

    /** The first is drawn in front: those just added, each in its turn, then the latest asked for. */
    var items by mutableStateOf<List<WishlistArrival>>(emptyList())
        private set

    /** Why one sent again failed once more, said in an alert. */
    var retryError by mutableStateOf<String?>(null)

    suspend fun add(draft: BookDraft, format: ReleaseFormat, from: String? = null, onShown: () -> Unit = {}) {
        val arrival = WishlistArrival.of(draft, format, from)
        val known = items.firstOrNull { it.isSame(arrival) }
        if (known != null) {
            onShown()
            return retry(known.id)
        }
        items = placed(items, arrival)
        onShown()
        send(arrival) {}
    }

    suspend fun retry(id: String) {
        val arrival = items.firstOrNull { it.id == id && it.state == WishlistArrival.State.Failed } ?: return
        retryError = null
        mark(id, WishlistArrival.State.Searching)
        send(arrival) { retryError = it }
    }

    /** Swiped away: a failed one is given up, one added is on the list. */
    fun dismiss(id: String) {
        items = items.filter { it.id != id }
    }

    private suspend fun send(arrival: WishlistArrival, onFailure: (String?) -> Unit) {
        val edition = try {
            request(arrival.draft, arrival.format)
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            val message = reportError(error)
            mark(arrival.id, WishlistArrival.State.Failed)
            onFailure(message)
            return
        }
        land(arrival.id, edition)
        showLanded()
    }

    /** Behind those landed before, in front of the others. */
    private fun placed(others: List<WishlistArrival>, arrival: WishlistArrival): List<WishlistArrival> {
        val (added, waiting) = others.partition { it.state.isAdded }
        return added + arrival + waiting
    }

    private fun land(id: String, edition: AwaitedEdition) {
        val arrival = items.firstOrNull { it.id == id } ?: return
        items = placed(items - arrival, arrival.copy(state = WishlistArrival.State.Added(edition)))
    }

    /** One at a time, so that two landing together are both seen in front. */
    private suspend fun showLanded() {
        if (isHolding) return
        isHolding = true
        try {
            while (true) {
                val front = items.firstOrNull()?.takeIf { it.state.isAdded } ?: break
                hold()
                dismiss(front.id)
            }
        } finally {
            isHolding = false
        }
    }

    private fun mark(id: String, state: WishlistArrival.State) {
        items = items.map { if (it.id == id) it.copy(state = state) else it }
    }
}

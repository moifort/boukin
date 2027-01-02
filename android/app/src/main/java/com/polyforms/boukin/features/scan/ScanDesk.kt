package com.polyforms.boukin.features.scan

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.library.LibraryDestination
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookOrigin
import kotlinx.coroutines.delay
import java.time.Instant

/**
 * The scans under way: the one open, the reviews put away to walk through the app, and the books that
 * just came out of one. Owned by the signed-in root: their covers float over every tab, and the next
 * account never sees them.
 */
@Stable
class ScanDesk(
    /** How long a book that landed stays, to be read and tapped. */
    private val hold: suspend () -> Unit = { delay(6_000) },
) {
    /** What a review put on the shelf or on the wishlist. */
    sealed interface Landed {
        data class OfBook(val book: Book) : Landed
        data class OfWish(val wish: Wish) : Landed

        val cover: Book
            get() = when (this) {
                is OfBook -> book
                is OfWish -> wish.cover
            }

        /** The page a tap opens. */
        val page: LibraryDestination
            get() = when (this) {
                is OfBook -> LibraryDestination.BookPage(book)
                is OfWish -> LibraryDestination.WishPage(wish)
            }
    }

    /** Under the scan's own id: its cover ticks in place rather than being swapped. */
    data class Landing(val id: String, val landed: Landed)

    private var isHolding = false

    var open by mutableStateOf<ScanSession?>(null)
        private set

    /** The reviews put away, the latest first. */
    var paused by mutableStateOf<List<ScanSession>>(emptyList())
        private set

    /** The books just added, each in its turn. */
    var landings by mutableStateOf<List<Landing>>(emptyList())
        private set

    fun begin(start: ScanStart, origin: BookOrigin.Kind? = null, client: ScanClient = ScanClient.live) {
        // A photo slow to come down may land over a review taken up meanwhile.
        open?.let { putAway(it.id) }
        open = ScanSession(start, origin, client)
    }

    /**
     * Ends the scan open, that one alone: an answer that comes back after the reader closed it does
     * not close the scan opened since. Says whether it did.
     */
    fun close(id: String): Boolean {
        if (open?.id != id) return false
        open = null
        return true
    }

    /**
     * Puts the review open away as a floating cover. Before the review there is no book to come back
     * to: the scan ends.
     */
    fun putAway(id: String): Boolean {
        val session = open?.takeIf { it.id == id } ?: return false
        if (session.isReviewing) {
            session.isPutAway = true
            session.frontedAt = Instant.now()
            paused = listOf(session) + paused
        }
        open = null
        return true
    }

    /** Takes a review up again where it was left. */
    fun resume(id: String) {
        if (open != null) return
        val session = paused.firstOrNull { it.id == id } ?: return
        paused = paused - session
        session.isPutAway = false
        session.frontedAt = Instant.now()
        open = session
    }

    /** Swiped away: a review is given up, a book that landed keeps its place. */
    fun dismiss(id: String) {
        paused = paused.filter { it.id != id }
        landings = landings.filter { it.id != id }
    }

    /**
     * The book of a scan went in: the scan is over, whether its review was open or put away
     * meanwhile, and its cover says so for a while.
     */
    suspend fun land(landed: Landed, from: String) {
        if (open?.id != from && paused.none { it.id == from }) return
        paused = paused.filter { it.id != from }
        landings = landings + Landing(from, landed)
        close(from)
        showLandings()
    }

    /** One at a time, so that two landing together are both seen in front. */
    private suspend fun showLandings() {
        if (isHolding) return
        isHolding = true
        try {
            while (true) {
                val front = landings.firstOrNull() ?: break
                hold()
                dismiss(front.id)
            }
        } finally {
            isHolding = false
        }
    }
}

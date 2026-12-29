package com.polyforms.shiori.features.book

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.components.molecules.LocalPageScroll
import com.polyforms.shiori.shared.components.molecules.LocalPutAwayPage
import com.polyforms.shiori.shared.components.molecules.PageScroll
import com.polyforms.shiori.shared.platform.LocalTakenUpPage
import com.polyforms.shiori.shared.platform.currentNavigator
import java.time.Instant

/** A book page put away to walk through the app: whose it is, how far it was read, and how to draw it again. */
data class PutAwayPage(
    /** The same for one book on one kind of page, from whatever list it opened. */
    val id: String,
    val cover: Book,
    val scroll: PageScroll,
    /** When it last came to the front, which orders the floating covers. */
    val frontedAt: Instant = Instant.now(),
    /** The page as it was: its view model travels with it, so what was made of the book there is still said. */
    val page: @Composable () -> Unit,
)

/**
 * The book pages put away as floating covers, and the one taken up again over the app. Owned by the
 * signed-in root, as the scans are.
 */
@Stable
class BookPageDesk {
    var open by mutableStateOf<PutAwayPage?>(null)
        private set

    /** The pages put away, the latest first. */
    var paused by mutableStateOf<List<PutAwayPage>>(emptyList())
        private set

    /**
     * Puts a page away. From a page pushed inside the one taken up again, that one goes too, right
     * behind: it would hide the covers. Says whether this closed the page over the app, and the page
     * asking with it.
     */
    fun putAway(page: PutAwayPage): Boolean {
        val covering = open
        open = null
        if (covering != null && covering.id != page.id) front(covering)
        front(page)
        return covering != null
    }

    /** The page taken up again, left by the back gesture or in the way of what comes next. */
    fun putAwayOpen() {
        val page = open ?: return
        open = null
        front(page)
    }

    /** Takes a page up again where it was left. */
    fun resume(id: String) {
        if (open != null) return
        val page = paused.firstOrNull { it.id == id } ?: return
        paused = paused - page
        page.scroll.restore()
        open = page.copy(frontedAt = Instant.now())
    }

    /** The page open as it now stands, its cover just picked: what the back gesture puts away. */
    fun update(page: PutAwayPage) {
        if (open?.id == page.id) open = page
    }

    /** Whether the page is put away or taken up again. */
    fun holds(id: String): Boolean = open?.id == id || paused.any { it.id == id }

    /** Closed for good. */
    fun close(id: String) {
        if (open?.id == id) open = null
    }

    fun dismiss(id: String) {
        paused = paused.filter { it.id != id }
    }

    private fun front(page: PutAwayPage) {
        paused = (listOf(page.copy(frontedAt = Instant.now())) + paused.filter { it.id != page.id }).take(LIMIT)
    }

    companion object {
        /** How many pages wait at once: the oldest leaves for a fourth. */
        const val LIMIT = 3
    }
}

/** Null where nothing holds the pages put away, as in a preview. */
val LocalBookPageDesk = staticCompositionLocalOf<BookPageDesk?> { null }

/**
 * Gives a book page its « Réduire la fiche »: [page] draws it again, over whatever the reader is on
 * by then. Nothing without a [cover] yet, nor where no desk holds the pages.
 *
 * Around the page and its bar alone: a screen it pushes is drawn by the stack, out of its reach.
 */
@Composable
fun PutsAway(id: String, cover: Book?, page: @Composable () -> Unit, content: @Composable () -> Unit) {
    val desk = LocalBookPageDesk.current
    if (desk == null) {
        content()
        return
    }
    val key = "page-$id"
    val navigator = currentNavigator
    val isResumed = LocalTakenUpPage.current == key
    val scroll = remember(key) { desk.open?.takeIf { isResumed && it.id == key }?.scroll ?: PageScroll() }
    LaunchedEffect(cover) {
        if (isResumed && cover != null) desk.update(PutAwayPage(key, cover, scroll, page = page))
    }
    val putAway: (() -> Unit)? = cover?.let { drawn ->
        { if (!desk.putAway(PutAwayPage(key, drawn, scroll, page = page))) navigator.pop() }
    }
    CompositionLocalProvider(LocalPageScroll provides scroll, LocalPutAwayPage provides putAway, content = content)
}

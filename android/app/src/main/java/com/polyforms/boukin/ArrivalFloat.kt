package com.polyforms.boukin

import com.polyforms.boukin.shared.platform.LocalTakenUpPage
import com.polyforms.boukin.shared.platform.FullScreenCover
import com.polyforms.boukin.features.book.PutAwayPage
import com.polyforms.boukin.features.book.BookPageDesk
import androidx.compose.runtime.key
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedEditionScreen
import com.polyforms.boukin.features.library.LibraryDestination
import com.polyforms.boukin.features.scan.ScanDesk
import com.polyforms.boukin.features.scan.ScanSession
import com.polyforms.boukin.features.wishlist.WishlistArrival
import com.polyforms.boukin.features.wishlist.WishlistArrivals
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.organisms.FloatingCovers
import com.polyforms.boukin.shared.components.organisms.FloatingItem
import com.polyforms.boukin.shared.platform.NavigationStack
import com.polyforms.boukin.shared.platform.Navigator
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.BoukinSheet
import com.polyforms.boukin.shared.platform.bottomCovered
import kotlinx.coroutines.launch

/**
 * The covers floating over the tabs, connected: what just landed in front, then the reviews and the
 * book pages waiting for the reader, the latest first, then what the server works on. Reads the
 * arrivals, the scans and the pages here, so a cover that comes or goes does not redraw every tab.
 */
@Composable
fun ArrivalFloat(arrivals: WishlistArrivals, desk: ScanDesk, pages: BookPageDesk, modifier: Modifier = Modifier, onOpen: (LibraryDestination) -> Unit) {
    val scope = rememberCoroutineScope()
    var opened by remember { mutableStateOf<AwaitedEdition?>(null) }
    fun tap(id: String) {
        val arrival = arrivals.items.firstOrNull { it.id == id }
        val landing = desk.landings.firstOrNull { it.id == id }
        if (arrival != null) {
            when (val state = arrival.state) {
                WishlistArrival.State.Searching -> Unit
                WishlistArrival.State.Failed -> scope.launch { arrivals.retry(id) }
                is WishlistArrival.State.Added -> {
                    arrivals.dismiss(id)
                    opened = state.edition
                }
            }
        } else if (landing != null) {
            desk.dismiss(id)
            onOpen(landing.landed.page)
        } else if (desk.open == null && pages.open == null) {
            // One full screen at a time; the id is one of theirs alone.
            desk.resume(id)
            pages.resume(id)
        }
    }
    FloatingCovers(
        floatingItems(arrivals, desk, pages),
        onTap = ::tap,
        onDismiss = { id ->
            arrivals.dismiss(id)
            desk.dismiss(id)
            pages.dismiss(id)
        },
        modifier.padding(end = 21.dp, bottom = bottomCovered() + 8.dp),
    )
    // Over the tab in front, whatever page it holds: closed, the reader is back on it. Back puts it
    // away, as the bar's button does.
    pages.open?.let { page ->
        key(page.id) {
            FullScreenCover({ pages.putAwayOpen() }) {
                NavigationStack(remember { Navigator(onPopRoot = { pages.close(page.id) }) }) {
                    CompositionLocalProvider(LocalTakenUpPage provides page.id) { page.page() }
                }
            }
        }
    }
    // A sheet, not a push: the tab in front may hold any page by now, and closing this one leaves the
    // reader on it.
    opened?.let { edition ->
        BoukinSheet({ opened = null }) { dismiss ->
            Box(Modifier.fillMaxSize()) { NavigationStack(remember { Navigator(onPopRoot = dismiss) }) { AwaitedEditionScreen(edition) } }
        }
    }
    arrivals.retryError?.let { BoukinAlert(L("Ajout impossible"), it, onDismiss = { arrivals.retryError = null }) }
}

/** The covers in their order. The one open is among them, under its own page, so putting it away moves nothing. */
internal fun floatingItems(arrivals: WishlistArrivals, desk: ScanDesk, pages: BookPageDesk): List<FloatingItem> {
    val reviews = listOfNotNull(desk.open?.takeIf { it.isReviewing }) + desk.paused
    val waiting = reviews.mapNotNull { review -> review.floating?.let { review.frontedAt to it } } +
        (listOfNotNull(pages.open) + pages.paused).map { it.frontedAt to it.floating }
    val (added, lookedUp) = arrivals.items.partition { it.state.isAdded }
    return added.map { it.floating } +
        desk.landings.map { it.floating } +
        waiting.sortedByDescending { it.first }.map { it.second } +
        lookedUp.map { it.floating }
}

private val WishlistArrival.floating: FloatingItem
    get() {
        val (caption, mark) = when (state) {
            WishlistArrival.State.Searching -> L("Recherche…") to FloatingItem.Mark.WORKING
            WishlistArrival.State.Failed -> L("Réessayer") to FloatingItem.Mark.FAILED
            is WishlistArrival.State.Added -> L("Dans la liste d'envies") to FloatingItem.Mark.ADDED
        }
        return FloatingItem(id, edition.cover, caption, mark, isDismissable = isDismissable)
    }

private val ScanDesk.Landing.floating: FloatingItem
    get() = FloatingItem(
        id,
        landed.cover,
        if (landed is ScanDesk.Landed.OfBook) L("Dans la bibliothèque") else L("Dans la liste d'envies"),
        FloatingItem.Mark.ADDED,
    )

/** Its cover alone, as a video in picture in picture: the line is only said. */
private val PutAwayPage.floating: FloatingItem
    get() = FloatingItem(id, cover, L("Voir la fiche (livre)"), FloatingItem.Mark.NONE, showsCaption = false)

/** Kept while its book is being saved: it lands on this very cover. */
private val ScanSession.floating: FloatingItem?
    get() {
        val (caption, mark) = when {
            isSaving -> L("Ajout…") to FloatingItem.Mark.WORKING
            hasFailed -> L("Réessayer") to FloatingItem.Mark.FAILED
            else -> L("À vérifier") to FloatingItem.Mark.NONE
        }
        return cover?.let { FloatingItem(id, it, caption, mark, isDismissable = !isSaving) }
    }

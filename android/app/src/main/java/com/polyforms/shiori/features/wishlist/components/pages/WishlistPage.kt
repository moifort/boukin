package com.polyforms.shiori.features.wishlist.components.pages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.home.components.organisms.PosterRow
import com.polyforms.shiori.features.home.components.organisms.PosterRowItem
import com.polyforms.shiori.features.library.components.organisms.LibraryLinkRow
import com.polyforms.shiori.features.library.shelfLabel
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.features.wishlist.WishlistSource
import com.polyforms.shiori.features.wishlist.entries
import com.polyforms.shiori.features.wishlist.WishlistRail
import com.polyforms.shiori.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.shiori.features.wishlist.components.organisms.wishlistPosterItem
import com.polyforms.shiori.features.wishlist.narrowed
import com.polyforms.shiori.features.wishlist.recommended
import com.polyforms.shiori.features.wishlist.recommendedBy
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.molecules.FilterPill
import com.polyforms.shiori.shared.components.molecules.FilterPills
import com.polyforms.shiori.shared.components.molecules.RowHeader
import com.polyforms.shiori.shared.components.molecules.RowHeaderStyle
import com.polyforms.shiori.shared.platform.MenuEntry
import com.polyforms.shiori.shared.platform.ToolbarFilterMenu
import com.polyforms.shiori.shared.platform.pageEndRoom
import java.time.Instant
import kotlinx.coroutines.launch

/** Everything the wishlist's page can ask for. */
sealed interface WishlistAction {
    data class OpenEdition(val edition: AwaitedEdition) : WishlistAction
    data class OpenWish(val wish: Wish) : WishlistAction

    /** "Retirer", from a cover's long press: off the list. */
    data class DropWish(val wish: Wish) : WishlistAction
    data class DropEdition(val edition: AwaitedEdition) : WishlistAction
    data class SelectGenre(val genre: BookGenre?) : WishlistAction
    /** "Livres", narrowed to one way in when a rail's header asked. */
    data class OpenBooks(val source: WishlistSource?) : WishlistAction

    /** "Livres" with "Disponibles" on, from "Récemment disponibles". */
    data object OpenAvailableBooks : WishlistAction

    /** "Livres" sorted by "Conseillé par", from "Conseillés". */
    data object OpenRecommended : WishlistAction

    data object OpenSeries : WishlistAction
    data object Refresh : WishlistAction
}

/**
 * "Liste d'envies", cut as the pile is: what came on last — an edition awaited coming back up the
 * day the watch sees it announced, dated or out —, what someone recommended, a friend or the account
 * a screenshot was scanned from, each under its recommender — then a rail per way a book came onto
 * the list: the reader's own shelf, the discoveries, the award winners, a followed author's, the
 * scans, the Goodreads import. An edition awaited sits in the rail of the page it was awaited from:
 * what can be had first, then what is announced under its day, then — greyed — what is not to be had
 * yet, so a way in whose books are all still to come is drawn too. Each cover's foot says what its
 * rail leaves out: the time since it was added, the friend, the award, the author, the genre, or an
 * edition's release day after the calendar. The pills narrow every rail to a genre;
 * a book with none shows under "Tout" alone. A section with nothing in it is not drawn. The screen's bar draws the title.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WishlistPage(
    wishlist: Wishlist,
    genres: List<BookGenre>,
    selectedGenre: BookGenre?,
    isLoading: Boolean,
    errorMessage: String?,
    now: Instant = Instant.now(),
    /** Whether the list holds a saga: the "Séries" row only then. */
    hasSeries: Boolean = true,
    /** What a recommender wears on "Conseillés", when they are known here. */
    avatarOf: (String?) -> AccountAvatar? = { null },
    onAction: suspend (WishlistAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: WishlistAction) {
        scope.launch { onAction(action) }
    }
    var refreshing by remember { mutableStateOf(false) }

    fun item(entry: WishlistEntry, rail: WishlistRail): PosterRowItem = wishlistPosterItem(entry, rail, now, avatarOf(entry.recommendedBy)) { action ->
        send(
            when (action) {
                is WishlistEntryAction.OpenWish -> WishlistAction.OpenWish(action.wish)
                is WishlistEntryAction.OpenEdition -> WishlistAction.OpenEdition(action.edition)
                is WishlistEntryAction.DropWish -> WishlistAction.DropWish(action.wish)
                is WishlistEntryAction.DropEdition -> WishlistAction.DropEdition(action.edition)
            },
        )
    }
    // One way in's rail: all its books and editions, the latest added first, as "Livres" opened from
    // it lists them; one not to be had yet keeps its place, greyed.
    fun items(source: WishlistSource): List<PosterRowItem> =
        wishlist.narrowed(source).entries.map { item(it, WishlistRail.Source(source)) }

    @Composable
    fun Rail(title: String, items: List<PosterRowItem>, opens: WishlistAction) {
        if (items.isEmpty()) return
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            RowHeader(title, Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE) { send(opens) }
            PosterRow(items) {}
        }
    }

    PullToRefreshBox(refreshing, onRefresh = {
        refreshing = true
        scope.launch {
            onAction(WishlistAction.Refresh)
            refreshing = false
        }
    }, Modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(top = 60.dp, bottom = pageEndRoom()),
            verticalArrangement = Arrangement.spacedBy(28.dp),
        ) {
            if (!wishlist.isEmpty || selectedGenre != null) {
                // As the library and a friend's page open their lists.
                Column(Modifier.padding(start = 20.dp, end = 20.dp, bottom = 0.dp)) {
                    LibraryLinkRow("book.pages", L("Livres")) { send(WishlistAction.OpenBooks(null)) }
                    if (hasSeries) LibraryLinkRow("square.stack", L("Séries")) { send(WishlistAction.OpenSeries) }
                }
            }
            if (genres.isNotEmpty()) {
                FilterPills(genres.map { FilterPill(it.name, it.label) }, selectedGenre?.name, { id -> send(WishlistAction.SelectGenre(id?.let { BookGenre.valueOf(it) })) })
            }
            // Each header opens "Livres", the latest added first: the whole list from the newest rail, else its own way in.
            Rail(L("Récemment ajoutés"), wishlist.recentlyAdded.map { item(it, WishlistRail.Recent) }, opens = WishlistAction.OpenBooks(null))
            Rail(L("Récemment disponibles"), wishlist.recentlyAvailable.map { item(WishlistEntry.OfEdition(it), WishlistRail.Available) }, opens = WishlistAction.OpenAvailableBooks)
            Rail(L("Conseillés"), wishlist.recommended.map { item(it, WishlistRail.Recommended) }, opens = WishlistAction.OpenRecommended)
            Rail(L("De votre bibliothèque"), items(WishlistSource.LIBRARY), opens = WishlistAction.OpenBooks(WishlistSource.LIBRARY))
            Rail(L("Découvertes"), items(WishlistSource.DISCOVERY), opens = WishlistAction.OpenBooks(WishlistSource.DISCOVERY))
            Rail(L("Primés"), items(WishlistSource.AWARD), opens = WishlistAction.OpenBooks(WishlistSource.AWARD))
            Rail(L("De vos auteurs"), items(WishlistSource.AUTHOR), opens = WishlistAction.OpenBooks(WishlistSource.AUTHOR))
            Rail(L("Scannés"), items(WishlistSource.SCAN), opens = WishlistAction.OpenBooks(WishlistSource.SCAN))
            Rail(L("Importés de Goodreads"), items(WishlistSource.GOODREADS), opens = WishlistAction.OpenBooks(WishlistSource.GOODREADS))
        }
        if (wishlist.isEmpty) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                when {
                    isLoading -> CircularProgressIndicator()
                    errorMessage != null -> FailureState(L("Liste d'envies indisponible"), errorMessage) { onAction(WishlistAction.Refresh) }
                    else -> EmptyState("bookmark", L("Aucune envie"), L("Ajoutez-y un livre depuis Découvrir ou chez un ami, ou guettez sa traduction."))
                }
            }
        }
    }
}

/** The format, in the bar: the genres hold the pills, as on the wishlist's "Séries". Only when the list holds more than one. */
@Composable
fun WishlistFormatMenu(formats: List<BookFormat>, selected: BookFormat?, onSelect: (BookFormat?) -> Unit) {
    if (formats.size <= 1) return
    ToolbarFilterMenu(
        "line.3.horizontal.decrease",
        selected?.shelfLabel ?: L("Tout"),
        listOf(MenuEntry.Item(L("Tout"), null, checked = selected == null) { onSelect(null) }) +
            formats.map { format -> MenuEntry.Item(format.shelfLabel, null, checked = selected == format) { onSelect(format) } },
    )
}

@Preview(showBackground = true)
@Composable
private fun WishlistPagePreview() = PreviewSurface {
    WishlistPage(
        wishlist = WishlistFixtures.wishlist,
        genres = WishlistFixtures.wishlist.genres,
        selectedGenre = null,
        isLoading = false,
        errorMessage = null,
    ) {}
}

@Preview(showBackground = true)
@Composable
private fun WishlistFormatMenuPreview() = PreviewSurface {
    WishlistFormatMenu(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), null) {}
}

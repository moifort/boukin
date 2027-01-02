package com.polyforms.boukin.features.wishlist.components.pages

import com.polyforms.boukin.features.wishlist.WishlistAvailability
import com.polyforms.boukin.features.wishlist.rail
import com.polyforms.boukin.features.wishlist.recommendedRail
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
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.home.components.organisms.PosterRow
import com.polyforms.boukin.features.home.components.organisms.PosterRowItem
import com.polyforms.boukin.features.library.components.organisms.LibraryLinkRow
import com.polyforms.boukin.features.library.shelfLabel
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.wishlist.Wishlist
import com.polyforms.boukin.features.wishlist.WishlistEntry
import com.polyforms.boukin.features.wishlist.WishlistFixtures
import com.polyforms.boukin.features.wishlist.WishlistRail
import com.polyforms.boukin.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.boukin.features.wishlist.components.organisms.wishlistPosterItem
import com.polyforms.boukin.features.wishlist.recommendedBy
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.molecules.FilterPill
import com.polyforms.boukin.shared.components.molecules.FilterPills
import com.polyforms.boukin.shared.components.molecules.RowHeader
import com.polyforms.boukin.shared.components.molecules.RowHeaderStyle
import com.polyforms.boukin.shared.platform.MenuEntry
import com.polyforms.boukin.shared.platform.ToolbarFilterMenu
import com.polyforms.boukin.shared.platform.pageEndRoom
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
    /** "Livres", narrowed to what a section's header holds. */
    data class OpenBooks(val availability: WishlistAvailability?) : WishlistAction

    /** "Livres" sorted by "Conseillé par", from "Conseillés". */
    data object OpenRecommended : WishlistAction

    data object OpenSeries : WishlistAction
    data object Refresh : WishlistAction
}

/**
 * "Liste d'envies", cut by whether a book can be had, so each sits in one section alone: what is out
 * or was wished for, the one the reader could have last first; what is announced under its day, the
 * soonest first; what is not out, greyed, the latest added first. Between them "Conseillés" lists
 * again what someone recommended, a friend or the account a screenshot was scanned from, each under
 * its recommender. Where a book came from is a filter of "Livres". The pills narrow every section to a
 * genre; a book with none shows under "Tout" alone. A section with nothing in it is not drawn. The
 * screen's bar draws the title.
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
    @Composable
    fun Rail(title: String, items: List<PosterRowItem>, opens: WishlistAction) {
        if (items.isEmpty()) return
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            RowHeader(title, Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE) { send(opens) }
            PosterRow(items) {}
        }
    }

    // What can be had, what is announced or what is not out; its header opens "Livres" narrowed to it.
    @Composable
    fun Section(availability: WishlistAvailability) =
        Rail(availability.label, wishlist.rail(availability).map { item(it, WishlistRail.Availability(availability)) }, opens = WishlistAction.OpenBooks(availability))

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
            Section(WishlistAvailability.AVAILABLE)
            Section(WishlistAvailability.DATED)
            Rail(L("Conseillés"), wishlist.recommendedRail.map { item(it, WishlistRail.Recommended) }, opens = WishlistAction.OpenRecommended)
            Section(WishlistAvailability.UNDATED)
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
    if (formats.size <= 1 && selected == null) return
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

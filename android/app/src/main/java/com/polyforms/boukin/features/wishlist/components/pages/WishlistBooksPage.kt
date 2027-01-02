package com.polyforms.boukin.features.wishlist.components.pages

import com.polyforms.boukin.features.wishlist.WishlistAvailability
import androidx.compose.material3.CircularProgressIndicator
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.platform.PullToRefreshSurface
import com.polyforms.boukin.shared.components.styles.Symbol
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.library.components.pages.fullWidth
import com.polyforms.boukin.features.library.shelfLabel
import com.polyforms.boukin.features.wishlist.WishlistEntry
import com.polyforms.boukin.features.wishlist.WishlistFixtures
import com.polyforms.boukin.features.wishlist.WishlistMonth
import com.polyforms.boukin.features.wishlist.WishlistOrder
import com.polyforms.boukin.features.wishlist.WishlistSource
import com.polyforms.boukin.features.wishlist.cover
import com.polyforms.boukin.features.wishlist.isUnavailable
import com.polyforms.boukin.features.wishlist.WishlistFoot
import com.polyforms.boukin.features.wishlist.foot
import com.polyforms.boukin.features.wishlist.mosaicFoot
import com.polyforms.boukin.features.wishlist.recommenders
import com.polyforms.boukin.features.wishlist.source
import com.polyforms.boukin.features.wishlist.sourceCaption
import com.polyforms.boukin.features.wishlist.months
import com.polyforms.boukin.features.wishlist.sources
import com.polyforms.boukin.features.wishlist.wishlistCaption
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.book.WishContextMenuBox
import com.polyforms.boukin.shared.components.CoverGridSize
import com.polyforms.boukin.shared.components.LocalCoverGridSize
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FilterPill
import com.polyforms.boukin.shared.components.molecules.FilterPills
import com.polyforms.boukin.shared.components.molecules.FilterSwitch
import com.polyforms.boukin.shared.components.organisms.BookCover
import com.polyforms.boukin.shared.components.organisms.CoverFoot
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.components.styles.saturation
import com.polyforms.boukin.shared.platform.MenuEntry
import com.polyforms.boukin.shared.platform.ToolbarFilterMenu
import com.polyforms.boukin.shared.platform.pageEndRoom
import kotlinx.coroutines.launch

/** Everything the wishlist's "Livres" page can ask for. */
sealed interface WishlistBooksAction {
    data class Open(val entry: WishlistEntry) : WishlistBooksAction

    /** "Retirer", from a cover's long press. */
    data class Drop(val entry: WishlistEntry) : WishlistBooksAction
    data class SelectGenre(val genre: BookGenre?) : WishlistBooksAction
    data class SelectSource(val source: WishlistSource?) : WishlistBooksAction

    /** "Trier par", in the bar's menu. */
    data class SelectOrder(val order: WishlistOrder) : WishlistBooksAction

    /** A section's title under "Conseillé par": the account's page. */
    data class OpenAccount(val name: String) : WishlistBooksAction

    /** "Disponibles", the pill after "Tout"; null once it, or the chip of another section, is taken off. */
    data class SelectAvailability(val availability: WishlistAvailability?) : WishlistBooksAction

    /** Pulled down: the wishlist asked again, as every other list. */
    data object Refresh : WishlistBooksAction
}

/**
 * The wishlist's "Livres", as the library's: the covers alone, as many to a row
 * ([CoverGridSize]), edge to edge, under the month each came onto the list. Every cover says where it came from at its foot, an edition
 * announced its day instead; one not to be had yet is greyed. The pills narrow it to what can be had
 * now and to a genre, behind the chip of "À paraître" or "Pas encore sortis" when opened from it; the
 * bar's menu ([WishlistBooksFilterMenu]) sorts it — by month added, or under
 * whoever recommended each book — and narrows it to a way in. A saga's own page draws it bare, without either. The screen's bar draws the title.
 */
@Composable
fun WishlistBooksPage(
    months: List<WishlistMonth>,
    genres: List<BookGenre>,
    selectedGenre: BookGenre?,
    /** What the list is narrowed to: "Disponibles" lights its pill, the other two wear a chip that takes them off. */
    availability: WishlistAvailability? = null,
    /** Whether the "Disponibles" pill is offered: not on a saga's page, nor on a list with nothing to wait for. */
    offersAvailable: Boolean = false,
    /** "Retirer" on a cover's long press; a friend's list offers none. */
    dropsWishes: Boolean = true,
    /** What the page says with nothing to show; null says no filter matches. */
    emptyMessage: String? = null,
    /** While the list loads: a list with nothing yet shows a spinner, never its empty state. */
    isLoading: Boolean = false,
    /** Why a list with nothing yet could not be read; its retry is a refresh. */
    errorMessage: String? = null,
    onAction: suspend (WishlistBooksAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: WishlistBooksAction) {
        scope.launch { onAction(action) }
    }
    // The chip leading the pills, for what the "Disponibles" pill does not say.
    val chip = availability?.takeIf { it != WishlistAvailability.AVAILABLE }?.label
    PullToRefreshSurface({ onAction(WishlistBooksAction.Refresh) }) {
        LazyVerticalGrid(
            GridCells.Fixed(LocalCoverGridSize.current.columns),
            Modifier.fillMaxSize().statusBarsPadding(),
            contentPadding = PaddingValues(top = 60.dp, bottom = pageEndRoom()),
            horizontalArrangement = Arrangement.spacedBy(CoverGridSize.SPACING),
            verticalArrangement = Arrangement.spacedBy(CoverGridSize.SPACING),
        ) {
            if (genres.isNotEmpty() || offersAvailable || chip != null) {
                fullWidth("pills") {
                    Box(Modifier.padding(bottom = 8.dp)) {
                        FilterPills(
                            genres.map { FilterPill(it.name, it.label) },
                            selectedGenre?.name,
                            { id -> send(WishlistBooksAction.SelectGenre(id?.let { BookGenre.valueOf(it) })) },
                            // A chip alone: "Tout" would have nothing to choose from.
                            allLabel = if (genres.isNotEmpty() || chip == null) L("Tout") else null,
                            toggle = if (offersAvailable && chip == null) FilterSwitch(WishlistAvailability.AVAILABLE.label, availability == WishlistAvailability.AVAILABLE) else null,
                            onToggle = { send(WishlistBooksAction.SelectAvailability(if (it) WishlistAvailability.AVAILABLE else null)) },
                            chip = chip,
                            onClearChip = { send(WishlistBooksAction.SelectAvailability(null)) },
                        )
                    }
                }
            }
            months.forEach { month ->
                item(key = "month-${month.id}", span = { GridItemSpan(maxLineSpan) }) {
                    SectionTitle(month) { send(WishlistBooksAction.OpenAccount(it)) }
                }
                items(month.entries, key = { "${month.id}-${it.id}" }) { entry ->
                    val state = (entry as? WishlistEntry.OfEdition)?.edition?.wishlistCaption
                    val foot = month.rail?.let { entry.foot(it) } ?: entry.mosaicFoot
                    WishContextMenuBox(
                        onOpen = { send(WishlistBooksAction.Open(entry)) },
                        onDrop = if (dropsWishes) ({ send(WishlistBooksAction.Drop(entry)) }) else null,
                        modifier = Modifier.semantics(mergeDescendants = true) {
                            // The grey is read out too: "Indisponible", then what the foot says, then
                            // where it came from, which a genre at the foot leaves unsaid.
                            val parts = listOfNotNull(entry.cover.title, state).toMutableList()
                            val origin = when (entry) {
                                is WishlistEntry.OfWish -> entry.wish.sourceCaption
                                is WishlistEntry.OfEdition -> entry.edition.sourceCaption
                            }
                            for (part in listOf(foot.text, origin)) if (part !in parts) parts += part
                            contentDescription = parts.joinToString(", ")
                        },
                    ) { MosaicCell(entry, foot) }
                }
            }
        }
        if (months.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                when {
                    isLoading -> CircularProgressIndicator()
                    errorMessage != null -> FailureState(L("Liste d'envies indisponible"), errorMessage) { onAction(WishlistBooksAction.Refresh) }
                    else -> EmptyState("bookmark", L("Aucune envie"), emptyMessage ?: L("Aucun livre ne correspond à ces filtres."))
                }
            }
        }
    }
}

/** A section's title: the month, the recommender; an account met on a screenshot opens its page, a chevron after its name. */
@Composable
private fun SectionTitle(section: WishlistMonth, onOpenAccount: (String) -> Unit) {
    val account = section.account
    Row(
        Modifier
            .padding(start = 20.dp, end = 20.dp, top = 14.dp, bottom = 8.dp)
            .then(if (account == null) Modifier else Modifier.plainClickable { onOpenAccount(account) }),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            section.title,
            style = Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = Boukin.colors.label,
            modifier = Modifier.semantics { heading() },
        )
        if (account != null) Icon(Symbol("chevron.right"), null, Modifier.size(14.dp), tint = Boukin.colors.secondaryLabel)
    }
}

/** One cover, as the library's mosaic draws it, its way in's word at its foot; an edition not to be had yet in black and white and dimmed, as a volume a series lacks. */
@Composable
private fun MosaicCell(entry: WishlistEntry, foot: WishlistFoot) {
    var width by remember { mutableStateOf(0.dp) }
    val density = LocalDensity.current
    Box(Modifier.fillMaxWidth().aspectRatio(2f / 3f).clipToBounds().onSizeChanged { width = with(density) { it.width.toDp() } }) {
        Box(Modifier.fillMaxSize().saturation(if (entry.isUnavailable) 0f else 1f)) {
            if (width > 0.dp) BookCover(entry.cover, width, showsAudioTag = false, cornerRadius = 0.dp)
        }
        if (entry.isUnavailable) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = PosterLabel.SET_ASIDE_DIMMING.toFloat())))
        CoverFoot(entry.cover, foot.text, Modifier.align(Alignment.BottomCenter), isGreyed = entry.isUnavailable)
    }
}

/**
 * The order and the way in: the pills hold what can be had and the genres. Only what the list holds
 * is offered; a single order and a single way in offer no menu, unless one is picked. Its button says the way in picked,
 * "Tout" when none is.
 */
@Composable
fun WishlistBooksFilterMenu(
    sources: List<WishlistSource>,
    selectedSource: WishlistSource?,
    /** The orders offered; one alone offers no "Trier par". */
    orders: List<WishlistOrder> = emptyList(),
    selectedOrder: WishlistOrder = WishlistOrder.ADDED,
    onAction: (WishlistBooksAction) -> Unit,
) {
    val offersSources = sources.size > 1 || selectedSource != null
    if (!offersSources && orders.size <= 1) return
    val entries = buildList {
        if (orders.size > 1) {
            add(MenuEntry.Header(L("Trier par")))
            orders.forEach { order ->
                add(MenuEntry.Item(order.label, checked = selectedOrder == order) { onAction(WishlistBooksAction.SelectOrder(order)) })
            }
        }
        if (offersSources) {
            add(MenuEntry.Header(L("Provenance")))
            add(MenuEntry.Item(L("Toutes"), checked = selectedSource == null) { onAction(WishlistBooksAction.SelectSource(null)) })
            sources.forEach { source ->
                add(MenuEntry.Item(source.label, checked = selectedSource == source) { onAction(WishlistBooksAction.SelectSource(source)) })
            }
        }
    }
    ToolbarFilterMenu("line.3.horizontal.decrease", selectedSource?.label ?: L("Tout"), entries)
}

@Preview(showBackground = true)
@Composable
private fun WishlistBooksPagePreview() = PreviewSurface {
    WishlistBooksPage(WishlistFixtures.wishlist.months(), WishlistFixtures.wishlist.genres, null) {}
}

@Preview(showBackground = true)
@Composable
private fun WishlistBooksPageRecommendersPreview() = PreviewSurface {
    WishlistBooksPage(WishlistFixtures.wishlist.recommenders(), WishlistFixtures.wishlist.genres, null, offersAvailable = true) {}
}

@Preview(showBackground = true)
@Composable
private fun WishlistBooksFilterMenuPreview() = PreviewSurface {
    WishlistBooksFilterMenu(WishlistFixtures.wishlist.sources, null, WishlistOrder.entries, WishlistOrder.RECOMMENDER) {}
}

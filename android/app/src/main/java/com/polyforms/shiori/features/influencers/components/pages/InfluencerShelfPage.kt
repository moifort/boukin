package com.polyforms.shiori.features.influencers.components.pages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.authors.components.organisms.AuthorAvatar
import com.polyforms.shiori.features.home.components.organisms.PosterRow
import com.polyforms.shiori.features.home.components.organisms.PosterRowItem
import com.polyforms.shiori.features.influencers.FollowedInfluencer
import com.polyforms.shiori.features.influencers.InfluencerFixtures
import com.polyforms.shiori.features.influencers.InfluencerListOrder
import com.polyforms.shiori.features.wishlist.WishlistRail
import com.polyforms.shiori.features.wishlist.WishlistSource
import com.polyforms.shiori.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.shiori.features.wishlist.components.organisms.wishlistPosterItem
import com.polyforms.shiori.features.wishlist.entries
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.book.BookQuickAction
import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.molecules.FilterPill
import com.polyforms.shiori.shared.components.molecules.FilterPills
import com.polyforms.shiori.shared.components.molecules.RowHeader
import com.polyforms.shiori.shared.components.molecules.RowHeaderStyle
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable
import com.polyforms.shiori.shared.platform.LargeTitle
import com.polyforms.shiori.shared.platform.pageEndRoom
import kotlinx.coroutines.launch

/** Everything the Library's list of influencers can ask for. */
sealed interface InfluencerShelfAction {
    data class OpenInfluencer(val influencer: FollowedInfluencer) : InfluencerShelfAction
    data class OpenBook(val book: Book) : InfluencerShelfAction
    data class Order(val order: InfluencerListOrder) : InfluencerShelfAction
    data class Menu(val book: Book, val action: BookQuickAction) : InfluencerShelfAction

    /** A cover of the wishlist: its page, or off the list. */
    data class Wishlist(val action: WishlistEntryAction) : InfluencerShelfAction
    data object Refresh : InfluencerShelfAction
}

/**
 * The accounts the reader scanned a post of, as the narrators list draws its people: a row per account
 * (its picture and its handle, opening its page), then the books it recommended as posters, the
 * wishlist's after those still to read. Pure and previewable.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InfluencerShelfPage(
    influencers: List<FollowedInfluencer>,
    order: InfluencerListOrder,
    isLoading: Boolean,
    errorMessage: String?,
    onAction: suspend (InfluencerShelfAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: InfluencerShelfAction) {
        scope.launch { onAction(action) }
    }
    var refreshing by remember { mutableStateOf(false) }
    PullToRefreshBox(refreshing, onRefresh = {
        refreshing = true
        scope.launch {
            onAction(InfluencerShelfAction.Refresh)
            refreshing = false
        }
    }, Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = pageEndRoom()),
            verticalArrangement = Arrangement.spacedBy(26.dp),
        ) {
            item(key = "title", contentType = "title") { LargeTitle(L("Influenceurs")) }
            item(key = "pills", contentType = "pills") {
                Column(Modifier.padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    RowHeader(L("Tous les influenceurs"), Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE)
                    FilterPills(InfluencerListOrder.entries.map { FilterPill(it.name, it.pillLabel) }, order.name, { id ->
                        InfluencerListOrder.entries.firstOrNull { it.name == id }?.let { send(InfluencerShelfAction.Order(it)) }
                    }, allLabel = null)
                }
            }
            items(influencers, key = { "influencer-${it.id}" }, contentType = { "influencer" }) { InfluencerRow(it, ::send) }
        }
        if (influencers.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                when {
                    isLoading -> CircularProgressIndicator()
                    errorMessage != null -> FailureState(L("Influenceurs indisponibles"), errorMessage) { onAction(InfluencerShelfAction.Refresh) }
                    else -> EmptyState("megaphone", L("Aucun influenceur"), L("Les comptes des captures d’écran scannées apparaîtront ici."))
                }
            }
        }
    }
}

@Composable
private fun InfluencerRow(influencer: FollowedInfluencer, send: (InfluencerShelfAction) -> Unit) {
    val colors = Shiori.colors
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            Modifier.padding(horizontal = 20.dp).plainClickable { send(InfluencerShelfAction.OpenInfluencer(influencer)) },
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AuthorAvatar(influencer.initial, influencer.avatarURL, size = 40.dp)
            Text(
                influencer.handle,
                style = Shiori.type.title3.copy(fontWeight = FontWeight.Bold),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            Icon(Symbol("chevron.right"), null, Modifier.size(16.dp), tint = colors.secondaryLabel)
        }
        PosterRow(
            influencer.ahead.map(::poster) +
                influencer.wishlist.entries.map { entry ->
                    wishlistPosterItem(entry, WishlistRail.Source(WishlistSource.SCAN)) { send(InfluencerShelfAction.Wishlist(it)) }
                } +
                influencer.behind.map(::poster),
            onMenu = { book, action -> send(InfluencerShelfAction.Menu(book, action)) },
        ) { send(InfluencerShelfAction.OpenBook(it)) }
    }
}

private fun poster(book: Book) = PosterRowItem(book, PosterLabel.of(book, PosterLabel.Context.RECENT))

@Preview(showBackground = true)
@Composable
private fun InfluencerShelfPagePreview() = PreviewSurface {
    InfluencerShelfPage(InfluencerFixtures.influencers(InfluencerListOrder.RECENT), InfluencerListOrder.RECENT, isLoading = false, errorMessage = null) {}
}

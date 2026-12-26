package com.polyforms.shiori.features.influencers.components.pages

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.authors.components.pages.PersonShelfAction
import com.polyforms.shiori.features.authors.components.pages.PersonShelfPage
import com.polyforms.shiori.features.authors.components.pages.shelvedPoster
import com.polyforms.shiori.features.influencers.FollowedInfluencer
import com.polyforms.shiori.features.influencers.InfluencerFixtures
import com.polyforms.shiori.features.wishlist.WishlistRail
import com.polyforms.shiori.features.wishlist.WishlistSource
import com.polyforms.shiori.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.shiori.features.wishlist.components.organisms.wishlistPosterItem
import com.polyforms.shiori.features.wishlist.entries
import com.polyforms.shiori.shared.L
import kotlinx.coroutines.launch

/** Everything the Library's list of influencers can ask for. */
sealed interface InfluencerShelfAction {
    /** What the authors' and the narrators' lists ask for too. */
    data class Shelf(val action: PersonShelfAction<FollowedInfluencer>) : InfluencerShelfAction

    /** A cover of the wishlist: its page, or off the list. */
    data class Wishlist(val action: WishlistEntryAction) : InfluencerShelfAction
}

/**
 * The accounts the reader scanned a post of, on the page the authors and the narrators are listed on:
 * the hearted alone, the one met last first, or A to Z. An account's rail draws the books it
 * recommended, the wishlist's between those still to read and the others. Pure and previewable.
 */
@Composable
fun InfluencerShelfPage(
    influencers: List<FollowedInfluencer>,
    order: AuthorListOrder,
    isLoading: Boolean,
    errorMessage: String?,
    onAction: suspend (InfluencerShelfAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    PersonShelfPage(
        title = L("Influenceurs"),
        failureTitle = L("Influenceurs indisponibles"),
        noFavoritesTitle = L("Aucun influenceur préféré"),
        noFavoritesMessage = L("Touchez le cœur sur la page d’un influenceur pour le retrouver ici."),
        people = influencers,
        order = order,
        isLoading = isLoading,
        errorMessage = errorMessage,
        // The server answers every account at once.
        hasMore = false,
        loadMoreFailed = false,
        emptySymbol = "megaphone",
        emptyTitle = L("Aucun influenceur"),
        emptyMessage = L("Les comptes des captures d’écran scannées apparaîtront ici."),
        posters = { influencer ->
            influencer.ahead.map(::shelvedPoster) +
                influencer.wishlist.entries.map { entry ->
                    wishlistPosterItem(entry, WishlistRail.Source(WishlistSource.SCAN)) { scope.launch { onAction(InfluencerShelfAction.Wishlist(it)) } }
                } +
                influencer.behind.map(::shelvedPoster)
        },
    ) { onAction(InfluencerShelfAction.Shelf(it)) }
}

@Preview(showBackground = true)
@Composable
private fun InfluencerShelfPagePreview() = PreviewSurface {
    InfluencerShelfPage(InfluencerFixtures.influencers(AuthorListOrder.RECENT), AuthorListOrder.RECENT, isLoading = false, errorMessage = null) {}
}

@Preview(name = "A to Z", showBackground = true)
@Composable
private fun InfluencerShelfPageByNamePreview() = PreviewSurface {
    InfluencerShelfPage(InfluencerFixtures.influencers(AuthorListOrder.NAME), AuthorListOrder.NAME, isLoading = false, errorMessage = null) {}
}

@Preview(name = "Favourites, none yet", showBackground = true)
@Composable
private fun InfluencerShelfPageNoFavoritePreview() = PreviewSurface {
    InfluencerShelfPage(emptyList(), AuthorListOrder.LOVED, isLoading = false, errorMessage = null) {}
}

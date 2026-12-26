package com.polyforms.shiori.features.wishlist.components.organisms

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.home.components.organisms.PosterRow
import com.polyforms.shiori.features.home.components.organisms.PosterRowItem
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.features.wishlist.WishlistRail
import com.polyforms.shiori.features.wishlist.entries
import com.polyforms.shiori.features.wishlist.foot
import com.polyforms.shiori.features.wishlist.isUnavailable
import com.polyforms.shiori.features.wishlist.recommendedBy
import com.polyforms.shiori.features.wishlist.recommenderLabel
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.book.PosterLabel
import java.time.Instant

/** What a cover of the wishlist asks for, in whichever rail it is drawn. */
sealed interface WishlistEntryAction {
    data class OpenWish(val wish: Wish) : WishlistEntryAction
    data class OpenEdition(val edition: AwaitedEdition) : WishlistEntryAction

    /** "Retirer", from the long press: off the list. */
    data class DropWish(val wish: Wish) : WishlistEntryAction
    data class DropEdition(val edition: AwaitedEdition) : WishlistEntryAction
}

/**
 * A cover of the wishlist with what its rail wants at its foot. One not to be had yet is greyed, and
 * TalkBack says so.
 */
fun wishlistPosterItem(
    entry: WishlistEntry,
    rail: WishlistRail,
    now: Instant = Instant.now(),
    /** What whoever recommended it wears, when they are known here; their initials without one. */
    recommenderAvatar: AccountAvatar? = null,
    onAction: (WishlistEntryAction) -> Unit,
): PosterRowItem {
    val foot = entry.foot(rail, now)
    val tag = if (rail == WishlistRail.Recommended) entry.recommendedBy?.let(::recommenderLabel) else null
    return when (entry) {
        is WishlistEntry.OfWish -> PosterRowItem(
            entry.wish.cover,
            PosterLabel(foot.text),
            dropWished = { onAction(WishlistEntryAction.DropWish(entry.wish)) },
            tag = tag,
            tagAvatar = recommenderAvatar ?: AccountAvatar.Initials,
            open = { onAction(WishlistEntryAction.OpenWish(entry.wish)) },
        )
        is WishlistEntry.OfEdition -> PosterRowItem(
            entry.edition.cover,
            if (entry.edition.isUnavailable) {
                PosterLabel(foot.text, dimming = PosterLabel.SET_ASIDE_DIMMING, isGreyed = true, spokenState = L("Indisponible"))
            } else {
                PosterLabel(foot.text)
            },
            dropWished = { onAction(WishlistEntryAction.DropEdition(entry.edition)) },
            tag = tag,
            tagAvatar = recommenderAvatar ?: AccountAvatar.Initials,
            open = { onAction(WishlistEntryAction.OpenEdition(entry.edition)) },
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun WishlistPosterItemPreview() = PreviewSurface {
    PosterRow(WishlistFixtures.wishlist.entries.map { wishlistPosterItem(it, WishlistRail.Recommended) {} }) {}
}

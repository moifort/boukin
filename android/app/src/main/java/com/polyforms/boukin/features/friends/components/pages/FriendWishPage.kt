package com.polyforms.boukin.features.friends.components.pages

import com.polyforms.boukin.features.discover.ReleaseFormat
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.discover.components.pages.UnownedBookPage
import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.features.friends.components.organisms.FriendToolbarTag
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.wishlist.WishlistFixtures
import com.polyforms.boukin.features.wishlist.release
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.SystemTint
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.book.BookState
import com.polyforms.boukin.shared.components.molecules.TakenState

/**
 * A book on a friend's wishlist, drawn as every book the reader does not hold is ([UnownedBookPage]):
 * the hero over the cover's colours, whose list it is on along the detail line, the white button that
 * orders it from its store, the "+" that puts it on the pile or among the books read, and "Envie",
 * which wishes for it on the reader's own list. Then its summary, its saga and its facts. Whose list
 * it is on sits in the bar, as on every page of a friend's book; no "…": no bell, no "Retirer", no
 * cover to pick, the friend's list is theirs.
 */
@Composable
fun FriendWishPage(
    wish: Wish,
    friendName: String,
    friendAvatar: AccountAvatar,
    /** The wish once described, as a book's page draws it. */
    shown: Book,
    store: UnownedBookStore?,
    isDescribing: Boolean,
    taken: TakenState? = null,
    isWished: Boolean = false,
    refusals: Int = 0,
    onChooseCover: (() -> Unit)? = null,
    onAdd: suspend (UnownedBookAddition, com.polyforms.boukin.shared.BookFormat, Boolean) -> Unit,
    onUndo: suspend () -> Unit = {},
    onToggleWish: suspend () -> Unit,
    /** The recording of a book in another language, awaited in the app's. */
    onAwait: suspend (ReleaseFormat) -> Unit = {},
    /** Its saga's volumes, this book in its place; empty draws no row. */
    sagaVolumes: List<SeriesStripItem> = emptyList(),
    /** The saga's catalogue is being built: covers wait in the row. */
    isCataloguingSaga: Boolean = false,
    /** The cover ringed in the saga's row. */
    sagaCurrentId: String = "",
    onOpenSaga: () -> Unit = {},
    onOpenSagaVolume: (Book) -> Unit = {},
    onOpenSagaLacking: (DiscoveredVolume) -> Unit = {},
    /** The friend's own page, from their avatar and name in the bar. */
    onOpenFriend: (() -> Unit)? = null,
) {
    // Whose list it is on, until the reader takes it: then where it went.
    val state = when (taken) {
        is TakenState.ToRead -> BookState.addedToPile
        is TakenState.Read -> BookState.addedAsRead
        else -> BookState(L("Liste d'envies de %@", friendName), SystemTint.GRAY)
    }
    UnownedBookPage(
        book = shown,
        onChooseCover = onChooseCover,
        releaseDate = null,
        store = store,
        isAlerted = false,
        onToggleBell = {},
        isDescribing = isDescribing,
        state = state,
        isOut = true,
        // On the shelf from here: an edition awaited is on the wish list.
        isAdded = taken is TakenState.ToRead || taken is TakenState.Read,
        sagaName = shown.series?.name,
        sagaVolumes = sagaVolumes,
        isCataloguingSaga = isCataloguingSaga,
        currentVolumeId = sagaCurrentId,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAddInFormat = onAdd,
        isWished = isWished,
        onToggleWish = onToggleWish,
        taken = taken,
        onUndo = onUndo,
        refusals = refusals,
        onAwait = onAwait,
        onOpenSaga = onOpenSaga,
        onOpenVolume = onOpenSagaVolume,
        onOpenLacking = onOpenSagaLacking,
        // Whose list it is, in the bar, as a friend's book page says whose book it is.
        barTag = { FriendToolbarTag(friendName, friendAvatar, Modifier.semantics { contentDescription = L("Chez %@", friendName) }, onOpen = onOpenFriend) },
    )
}

@Preview(showBackground = true)
@Composable
private fun FriendWishPagePreview() = PreviewSurface {
    val wish = WishlistFixtures.wishes[0]
    FriendWishPage(
        wish,
        "Camille",
        AccountAvatar.Initials,
        wish.release.book("wish-${wish.id}"),
        store = null,
        isDescribing = false,
        onAdd = { _, _, _ -> },
        onToggleWish = {},
    )
}

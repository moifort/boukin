package com.polyforms.shiori.features.wishlist.components.pages

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.discover.components.pages.UnownedBookAddition
import com.polyforms.shiori.features.discover.components.pages.UnownedBookPage
import com.polyforms.shiori.features.discover.components.pages.UnownedBookStore
import com.polyforms.shiori.features.influencers.Recommender
import com.polyforms.shiori.features.influencers.recommender
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.features.wishlist.originLine
import com.polyforms.shiori.features.wishlist.release
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.DiscoveredVolume
import com.polyforms.shiori.shared.SeriesStripItem
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.SystemTint
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.book.BookState

/**
 * A book wished for, drawn as a book to have is ([UnownedBookPage]): the hero over the cover's
 * colours, where it came from on the detail line, the white button that orders it from its store
 * and the "+" that puts it on the pile or among the books read, which says "Envie" and asks before
 * taking the book off the list. Then its summary, its saga and its facts. No bell: nothing is awaited.
 */
@Composable
fun WishPage(
    wish: Wish,
    /** The wish once described, as a book's page draws it. */
    shown: Book,
    store: UnownedBookStore?,
    isDescribing: Boolean,
    onAdd: suspend (ReadingStatus, Boolean) -> Unit,
    onRemove: suspend () -> Unit,
    /** Another cover picked for the book, for every reader. */
    onChooseCover: (() -> Unit)? = null,
    /** Who recommended it, and what they said of it. */
    onEditRecommendation: (() -> Unit)? = null,
    /** Its saga's volumes, this book in its place; empty draws no row. */
    sagaVolumes: List<SeriesStripItem> = emptyList(),
    /** The saga's catalogue is being built: covers wait in the row. */
    isCataloguingSaga: Boolean = false,
    /** The cover ringed in the saga's row. */
    sagaCurrentId: String = "",
    onOpenSaga: () -> Unit = {},
    onOpenSagaVolume: (Book) -> Unit = {},
    onOpenSagaLacking: (DiscoveredVolume) -> Unit = {},
    /** What whoever recommended it wears beside their words, when they are known here; else their account's picture. */
    recommenderAvatar: AccountAvatar? = null,
    recommenderPortrait: String? = null,
    /** The page of whoever recommended it: a friend, or the account whose screenshot it was scanned from. */
    onOpenRecommender: (Recommender) -> Unit = {},
) {
    UnownedBookPage(
        book = shown,
        releaseDate = null,
        store = store,
        isAlerted = false,
        onToggleBell = {},
        isDescribing = isDescribing,
        state = wish.originLine?.let { BookState(it, SystemTint.GRAY) },
        isOut = true,
        isAdded = false,
        sagaName = shown.series?.name,
        sagaVolumes = sagaVolumes,
        isCataloguingSaga = isCataloguingSaga,
        currentVolumeId = sagaCurrentId,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAdd = { addition, hidden -> onAdd(if (addition == UnownedBookAddition.READ) ReadingStatus.READ else ReadingStatus.TO_READ, hidden) },
        // The book is on the list: "+ Ajouter" says "Envie", and a tap on it asks before taking it off.
        isWished = true,
        onToggleWish = onRemove,
        onOpenSaga = onOpenSaga,
        onOpenVolume = onOpenSagaVolume,
        onOpenLacking = onOpenSagaLacking,
        onChooseCover = onChooseCover,
        onEditRecommendation = onEditRecommendation,
        recommendedBy = wish.recommendedBy,
        recommendationComment = wish.recommendation?.comment,
        onOpenRecommender = wish.recommender?.let { recommender -> { onOpenRecommender(recommender) } },
        recommenderAvatar = recommenderAvatar,
        recommenderPortrait = recommenderPortrait,
    )
}

@Preview(showBackground = true)
@Composable
private fun WishPagePreview() = PreviewSurface {
    val wish = WishlistFixtures.wishes[0]
    WishPage(wish, wish.release.book(wish.id), UnownedBookStore("https://www.amazon.fr/s?k=Piranesi", UnownedBookStore.Seller.Amazon), isDescribing = false, onAdd = { _, _ -> }, onRemove = {})
}

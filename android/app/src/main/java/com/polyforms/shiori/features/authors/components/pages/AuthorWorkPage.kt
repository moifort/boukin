package com.polyforms.shiori.features.authors.components.pages

import com.polyforms.shiori.features.discover.ReleaseFormat
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.discover.components.pages.UnownedBookAddition
import com.polyforms.shiori.features.discover.components.pages.UnownedBookPage
import com.polyforms.shiori.features.discover.components.pages.UnownedBookStore
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.DiscoveredVolume
import com.polyforms.shiori.shared.SeriesStripItem
import com.polyforms.shiori.shared.book.BookState
import com.polyforms.shiori.shared.components.molecules.TakenState

/**
 * A book an author's page offers to discover, or a recording a narrator's page does, drawn as every
 * book the reader does not hold is ([UnownedBookPage]): the hero over the cover's colours, the white
 * button that orders it from its store, the "+" that puts it on the pile, among the books read or on
 * the wishlist. A recording is ordered from Audible, and a work still to come is preordered, its day
 * in the hero. Then its summary, its saga and its facts.
 */
@Composable
fun AuthorWorkPage(
    /** The work once described, as a book's page draws it. */
    shown: Book,
    store: UnownedBookStore?,
    /** The day of a work announced or just out. Null keeps its year alone. */
    releaseDate: String? = null,
    isUpcoming: Boolean = false,
    isDescribing: Boolean,
    taken: TakenState? = null,
    isWished: Boolean = false,
    refusals: Int = 0,
    onChooseCover: (() -> Unit)? = null,
    onAdd: suspend (UnownedBookAddition, com.polyforms.shiori.shared.BookFormat, Boolean) -> Unit,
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
) {
    // Where it went once the reader took it; nothing before.
    val state = when (taken) {
        is TakenState.ToRead -> BookState.addedToPile
        is TakenState.Read -> BookState.addedAsRead
        else -> null
    }
    UnownedBookPage(
        book = shown,
        onChooseCover = onChooseCover,
        releaseDate = releaseDate,
        store = store,
        isAlerted = false,
        isDescribing = isDescribing,
        state = state,
        isOut = !isUpcoming,
        // On the shelf from here: an edition awaited is on the wish list.
        isAdded = taken is TakenState.ToRead || taken is TakenState.Read,
        sagaName = shown.series?.name,
        sagaVolumes = sagaVolumes,
        isCataloguingSaga = isCataloguingSaga,
        currentVolumeId = sagaCurrentId,
        additions = if (isUpcoming) listOf(UnownedBookAddition.WISHLIST) else listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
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
    )
}

@Preview(showBackground = true)
@Composable
private fun AuthorWorkPagePreview() = PreviewSurface {
    val work = DebugFixtures.authorPage.booksNotHeld[0]
    AuthorWorkPage(work.release("Patrick Rothfuss").book("work"), store = UnownedBookStore("https://www.amazon.fr", UnownedBookStore.Seller.Amazon), isDescribing = false, onAdd = { _, _, _ -> }, onToggleWish = {})
}

@Preview(showBackground = true)
@Composable
private fun AuthorWorkPageUpcomingRecordingPreview() = PreviewSurface {
    val recording = DebugFixtures.recordingToCome
    AuthorWorkPage(
        recording.release("Dan Simmons").book("work"),
        store = UnownedBookStore("https://www.audible.fr/pd/B0HNPC2DBH", UnownedBookStore.Seller.Audible),
        releaseDate = recording.date,
        isUpcoming = true,
        isDescribing = false,
        onAdd = { _, _, _ -> },
        onToggleWish = {},
    )
}

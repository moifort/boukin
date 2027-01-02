package com.polyforms.boukin.features.discover.components.pages

import com.polyforms.boukin.features.discover.isOutUndated
import com.polyforms.boukin.features.discover.Release
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.DiscoveryVolume
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.discover.book
import com.polyforms.boukin.features.series.components.organisms.store
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.ReleaseDateText
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.book.BookState
import com.polyforms.boukin.shared.components.molecules.TakenState
import kotlinx.coroutines.launch

/** Everything an announced volume's page can ask for. */
sealed interface AnnouncedVolumeAction {
    data object Close : AnnouncedVolumeAction

    /** On the pile, read already or on the wishlist, filed in its saga at its number. */
    data class Add(val addition: UnownedBookAddition, val format: com.polyforms.boukin.shared.BookFormat, val hidden: Boolean) : AnnouncedVolumeAction

    /** The "+"'s capsule pressed again: off the shelf. */
    data object UndoAdd : AnnouncedVolumeAction

    /** "Envies": onto the wishlist, or off it. */
    data object ToggleWish : AnnouncedVolumeAction

    /** Its edition awaited in a format, from the "+". */
    data class AwaitEdition(val format: ReleaseFormat) : AnnouncedVolumeAction
    data object OpenSaga : AnnouncedVolumeAction

    /** The saga's alerts on or off, from the bell. */
    data object ToggleFollowed : AnnouncedVolumeAction

    /** One of the reader's own volumes in the saga's row. */
    data class OpenVolume(val book: Book) : AnnouncedVolumeAction

    /** A volume of the saga the reader lacks, in the saga's row. */
    data class OpenLacking(val volume: DiscoveredVolume) : AnnouncedVolumeAction

    /** Another cover picked for it, for every reader. */
    data object ChooseCover : AnnouncedVolumeAction
}

/**
 * A volume announced, opened from Actu, the home page or its saga, drawn as a book not in the
 * library is ([UnownedBookPage]): the reader's own book page, its day pinned in the hero's corner.
 * It opens at once on what the look on the web found, then fills in as a book's page once the model
 * described it, for every reader at once. The bell is the saga's: it alerts on every volume's day.
 */
@Composable
fun AnnouncedVolumePage(
    opened: DiscoveryVolume,
    /** The book once described, or as the look on the web knows it until then. */
    shown: Book,
    isDescribing: Boolean,
    added: Boolean,
    /** Whether the saga's row leads to its page. Not when opened from the saga's page: the row leads back. */
    linksToSaga: Boolean,
    isFollowed: Boolean = true,
    taken: TakenState? = null,
    isWished: Boolean = false,
    refusals: Int = 0,
    /** The editions the "+" offers to await. */
    awaitable: List<ReleaseFormat> = emptyList(),
    sagaVolumes: List<SeriesStripItem> = emptyList(),
    /** The saga's catalogue is being built: covers wait in the row. */
    isCataloguingSaga: Boolean = false,
    /**
     * The volume as the server described it, whose store a row's volume may lack: the recording's
     * page once Audible confirmed it. Null reads the volume as it was opened.
     */
    described: Release? = null,
    onAction: suspend (AnnouncedVolumeAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun act(action: AnnouncedVolumeAction) {
        scope.launch { onAction(action) }
    }
    val series = opened.saga.series
    val volume = described?.let { opened.volume.copy(isbn13 = it.isbn13 ?: opened.volume.isbn13, audibleURL = it.storeURL, release = it) }
        ?: opened.volume
    val store = volume.store(series.isAudio, series.author ?: "")
    // Said on the detail line only when the calendar leaf does not say it: once added, once out, or announced with no date yet.
    val state = when {
        added -> BookState.addedToPile
        opened.isOutUndated -> null
        opened.volume.date?.let { ReleaseDateText.isUpcoming(it) } == true -> null
        else -> BookState.release(opened.volume.date)
    }
    UnownedBookPage(
        book = shown,
        releaseDate = opened.volume.date,
        store = store,
        isAlerted = isFollowed,
        onToggleBell = { act(AnnouncedVolumeAction.ToggleFollowed) },
        isDescribing = isDescribing,
        state = state,
        isOut = if (opened.isOutUndated) true else null,
        isAdded = added,
        sagaName = series.name,
        sagaVolumes = sagaVolumes,
        isCataloguingSaga = isCataloguingSaga,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAddInFormat = { addition, format, hidden -> onAction(AnnouncedVolumeAction.Add(addition, format, hidden)) },
        isWished = isWished,
        onToggleWish = { onAction(AnnouncedVolumeAction.ToggleWish) },
        taken = taken,
        onUndo = { onAction(AnnouncedVolumeAction.UndoAdd) },
        refusals = refusals,
        awaitable = awaitable,
        onAwait = { onAction(AnnouncedVolumeAction.AwaitEdition(it)) },
        onOpenSaga = { act(if (linksToSaga) AnnouncedVolumeAction.OpenSaga else AnnouncedVolumeAction.Close) },
        onOpenVolume = { act(AnnouncedVolumeAction.OpenVolume(it)) },
        onOpenLacking = { act(AnnouncedVolumeAction.OpenLacking(it)) },
        onChooseCover = { act(AnnouncedVolumeAction.ChooseCover) },
    )
}

@Preview(showBackground = true)
@Composable
private fun AnnouncedVolumePagePreview() = PreviewSurface {
    val opened = DiscoveryVolume(DebugFixtures.sagas[0], DebugFixtures.announcedVolume)
    AnnouncedVolumePage(opened, opened.book, isDescribing = true, added = false, linksToSaga = true) {}
}

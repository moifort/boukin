package com.polyforms.boukin.features.discover.components.pages

import com.polyforms.boukin.features.discover.StoreAnswer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.influencers.Recommender
import com.polyforms.boukin.features.influencers.recommender
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReleaseDateText
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.SystemTint
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.book.BookState
import com.polyforms.boukin.shared.book.FactTile
import com.polyforms.boukin.shared.components.molecules.TakenState
import kotlinx.coroutines.launch

/** Everything an awaited edition's page can ask for. */
sealed interface AwaitedEditionAction {
    data object Close : AwaitedEditionAction

    /** On the pile, filed in the saga of the reader's copy, or read already. */
    data class Add(val addition: UnownedBookAddition, val hidden: Boolean) : AwaitedEditionAction

    /** The capsule pressed again: off the shelf. */
    data object UndoAdd : AwaitedEditionAction

    /** Taken off the wish list from the "…" or the capsule, once confirmed: the page closes behind it. */
    data object StopAwaiting : AwaitedEditionAction

    /** The reader's copy, or another of their volumes, in the saga's row. */
    data class OpenVolume(val book: Book) : AwaitedEditionAction
    data object OpenSaga : AwaitedEditionAction

    /** A volume of the saga the reader lacks, in the saga's row. */
    data class OpenLacking(val volume: DiscoveredVolume) : AwaitedEditionAction

    /** Another cover picked for it, for every reader. */
    data object ChooseCover : AwaitedEditionAction

    /** Who recommended it, and what they said of it. */
    data object EditRecommendation : AwaitedEditionAction

    /** The page of whoever recommended it. */
    data class OpenRecommender(val recommender: Recommender) : AwaitedEditionAction
}

/**
 * One awaited edition — a translation or a recording of a book the reader holds — drawn as a book
 * to come is ([UnownedBookPage]): the reader's own book page, its day pinned in the hero's corner,
 * the saga of their copy under it, their copy ringed. No bell and no "+ Ajouter": an edition
 * awaited is on the wish list already, as its capsule says. The "…" puts it on
 * the shelf once out, and "Retirer de la liste", last in it and asked first as a book's "Supprimer"
 * is, takes it off, ending the wait with it.
 */
@Composable
fun AwaitedEditionPage(
    edition: AwaitedEdition,
    /** The edition once described, as a book's page draws it. */
    shown: Book,
    /** Where it is ordered, as its description left it; null draws no store. */
    store: UnownedBookStore?,
    storeAnswer: StoreAnswer = StoreAnswer.ANSWERED,
    isDescribing: Boolean,
    added: Boolean = false,
    taken: TakenState? = null,
    refusals: Int = 0,
    sagaVolumes: List<SeriesStripItem> = emptyList(),
    /** The saga's catalogue is being built: covers wait in the row. */
    isCataloguingSaga: Boolean = false,
    /** The cover ringed in the saga's row: the reader's copy, or this edition. */
    sagaCurrentId: String? = null,
    /** What whoever recommended it wears beside their words, when they are known here; else their account's picture. */
    recommenderAvatar: AccountAvatar? = null,
    recommenderPortrait: String? = null,
    onAction: suspend (AwaitedEditionAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun act(action: AwaitedEditionAction) {
        scope.launch { onAction(action) }
    }
    // Said on the detail line only when the calendar leaf does not say it: once out, or announced with no date.
    val state = when {
        taken is TakenState.ToRead -> BookState.addedToPile
        taken is TakenState.Read -> BookState.addedAsRead
        edition.state == AwaitedState.UNANNOUNCED -> null
        edition.state == AwaitedState.ANNOUNCED && edition.date?.let { ReleaseDateText.isUpcoming(it) } == true -> null
        else -> BookState(edition.stateLine, edition.stateTint ?: SystemTint.GRAY)
    }
    UnownedBookPage(
        book = shown,
        releaseDate = edition.date,
        store = store,
        isAlerted = true,
        isDescribing = isDescribing,
        state = state,
        stateTag = if (edition.state == AwaitedState.UNANNOUNCED && !added) L("Pas annoncé") else null,
        isOut = edition.state == AwaitedState.AVAILABLE,
        isAdded = if (edition.isAddable) added else null,
        // Its title in its own language, heading the facts when the edition translates it.
        leadingTiles = if (edition.title == edition.originalTitle) emptyList() else listOf(FactTile("originalTitle", L("Titre original"), edition.originalTitle, isWide = true)),
        sagaName = shown.series?.name,
        sagaVolumes = sagaVolumes,
        isCataloguingSaga = isCataloguingSaga,
        currentVolumeId = sagaCurrentId ?: edition.bookId,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAdd = { addition, hidden -> onAction(AwaitedEditionAction.Add(addition, hidden)) },
        taken = taken,
        onUndo = { onAction(AwaitedEditionAction.UndoAdd) },
        refusals = refusals,
        awaited = edition.format,
        storeAnswer = storeAnswer,
        onOpenSaga = { act(AwaitedEditionAction.OpenSaga) },
        onOpenVolume = { act(AwaitedEditionAction.OpenVolume(it)) },
        onOpenLacking = { act(AwaitedEditionAction.OpenLacking(it)) },
        onRemoveFromList = { onAction(AwaitedEditionAction.StopAwaiting) },
        onChooseCover = { act(AwaitedEditionAction.ChooseCover) },
        onEditRecommendation = { act(AwaitedEditionAction.EditRecommendation) },
        recommendedBy = edition.recommendedBy,
        recommendationComment = edition.recommendation?.comment,
        onOpenRecommender = edition.recommender?.let { recommender -> { act(AwaitedEditionAction.OpenRecommender(recommender)) } },
        recommenderAvatar = recommenderAvatar,
        recommenderPortrait = recommenderPortrait,
    )
}

@Preview(showBackground = true)
@Composable
private fun AwaitedEditionPagePreview() = PreviewSurface {
    val edition = DebugFixtures.discoverAwaited[0].copy(recommendedBy = "Léa", recommendation = BookRecommendation("Léa", "Lis-le cet été, d'une traite."))
    AwaitedEditionPage(edition, edition.cover, edition.release.store, isDescribing = false) {}
}

package com.polyforms.shiori.features.authors

import com.polyforms.shiori.features.book.OpensBookPeople
import com.polyforms.shiori.features.book.PutsAway
import com.polyforms.shiori.shared.platform.ReloadsOnWideChange
import com.polyforms.shiori.features.discover.components.pages.UnownedBookStore
import com.polyforms.shiori.features.discover.components.pages.store
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.authors.components.pages.AuthorWorkPage
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoverClient
import com.polyforms.shiori.features.discover.Release
import com.polyforms.shiori.features.discover.ReleaseDescriber
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.ReleaseItem
import com.polyforms.shiori.features.discover.ReleaseSaga
import com.polyforms.shiori.features.discover.components.organisms.filled
import com.polyforms.shiori.features.discover.components.pages.UnownedBookAddition
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookOrigin
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.components.molecules.TakenState
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError

/**
 * A book an author's page offers to discover, on its own page: its description, asked for when it
 * opens — shared by every reader, paid the first time anybody opens it — and what the reader makes
 * of it: on their pile, read already, or on their wishlist.
 */
class AuthorWorkViewModel(val work: AuthorWork, private val item: ReleaseItem, author: String, private val client: DiscoverClient) {
    val author: String = work.author ?: author
    private val describer = ReleaseDescriber(work.release(author).naming(item)) { client.describe(item) }

    /** The work as the rail drew it, then as the server described it. */
    val releaseKey get() = describer.release.key
    fun drawCover(url: String) = describer.drawCover(url)
    val shown: Book
        get() {
            val book = describer.release.book("work-${work.id}")
            return if (book.format == BookFormat.BOOK && work.drawnFormat != null) book.copy(format = work.drawnFormat) else book
        }
    val store: UnownedBookStore? get() = describer.release.store

    /** The day of a work announced or just out; null for one out for long. */
    val releaseDate: String? get() = describer.release.date

    /** Whether it is still to come: its store takes a preorder. */
    val isUpcoming: Boolean
        get() {
            val release = describer.release
            return release.state == AwaitedState.ANNOUNCED && release.date?.let { ReleaseDateText.isUpcoming(it) } ?: true
        }
    val isDescribing: Boolean get() = describer.isDescribing

    suspend fun describe() = describer.describe()

    /** Its saga's row, read once the server names the saga. */
    val saga = ReleaseSaga(client::sagaVolumes, client::cataloguedSagaVolumes)
    val namedSeriesId: String? get() = describer.release.series?.id

    suspend fun loadSaga() = saga.load(shown)

    var taken by mutableStateOf<TakenState?>(null)
        private set
    var isWished by mutableStateOf(false)
        private set
    var refusals by mutableIntStateOf(0)
        private set
    var actionError by mutableStateOf<String?>(null)

    /** Whether something was added from here: the author's page reloads on the way back, the work then off its rail. */
    var changedLibrary = false
        private set
    private var bookAdded: String? = null
    private var wishId: String? = null

    /** The edition awaited from here, which its capsule pressed again gives up. */
    private var awaitedId: String? = null
    private val isAudio get() = work.format == ReleaseFormat.AUDIOBOOK
    private val wishOrigin get() = if (item is ReleaseItem.AcclaimedBook) Wish.Origin.DISCOVERY else Wish.Origin.AUTHOR

    /** The book as it lands on the reader's side: what the page showed of it, found on its author's or narrator's page. */
    private fun draft(status: ReadingStatus, selected: BookFormat): BookDraft {
        val isAudio = selected == BookFormat.AUDIOBOOK
        val shown = shown
        return BookDraft(
            title = shown.title,
            // Everybody its page named; else whose list it came from, when anybody is known.
            authors = shown.authors.filter { it.isNotEmpty() }.ifEmpty { listOf(author).filter { it.isNotEmpty() } },
            format = selected,
            media = if (isAudio) emptyList() else BookDraft(shown.title).media,
            language = shown.language ?: work.language,
            isbn13 = shown.isbn13.takeIf { selected == shown.format },
            coverURL = shown.coverURL,
            status = status,
            // A saga's first volume joins the saga the Series tab and the saga screen know.
            series = shown.series ?: work.series,
            origin = BookOrigin(if (item is ReleaseItem.AcclaimedBook) BookOrigin.Kind.DISCOVER else BookOrigin.Kind.AUTHOR),
        ).filled(shown)
    }

    suspend fun add(addition: UnownedBookAddition, selected: BookFormat, hidden: Boolean = false) {
        val isAudio = selected == BookFormat.AUDIOBOOK
        if (addition == UnownedBookAddition.WISHLIST) return toggleWish(selected)
        val read = addition == UnownedBookAddition.READ
        try {
            bookAdded = client.addSuggestion(draft(if (read) ReadingStatus.READ else ReadingStatus.TO_READ, selected).copy(hidden = hidden))
            changedLibrary = true
            taken = if (read) TakenState.Read(isAudio) else TakenState.ToRead(isAudio)
        } catch (error: Throwable) {
            refused(error)
        }
    }

    /** Awaits the book's edition in the app's language, in a format. */
    suspend fun awaitEdition(format: ReleaseFormat) {
        try {
            awaitedId = client.awaitEdition(draft(ReadingStatus.TO_READ, shown.format), format, wishOrigin).id
            taken = TakenState.Awaited(format)
        } catch (error: Throwable) {
            refused(error)
        }
    }

    /** The capsule pressed again: the book leaves the shelf, or the edition is no longer awaited. */
    suspend fun undoAdd() {
        try {
            awaitedId?.let { client.stopAwaiting(it) }
            awaitedId = null
            bookAdded?.let { client.deleteBook(it) }
            bookAdded = null
            taken = null
        } catch (error: Throwable) {
            refused(error)
        }
    }

    suspend fun toggleWish(selected: BookFormat = shown.format) {
        try {
            val id = wishId
            if (id != null) {
                client.removeWish(id)
                wishId = null
                isWished = false
            } else {
                wishId = client.wish(draft(ReadingStatus.TO_READ, selected), wishOrigin, author)
                isWished = true
            }
        } catch (error: Throwable) {
            refused(error)
        }
    }

    private fun refused(error: Throwable) {
        if (isCancellation(error)) throw error
        refusals += 1
        actionError = reportError(error)
    }
}

/** The work with the key of whose list offers it, known before the server describes it: its author's, or its narrator's. */
private fun Release.naming(item: ReleaseItem): Release = when {
    item is ReleaseItem.AuthorWork && authorKeys == null -> copy(authorKeys = listOf(item.authorKey))
    item is ReleaseItem.NarratorWork && narratorKeys == null && narrators.size == 1 -> copy(narratorKeys = listOf(item.narratorKey))
    else -> this
}

/**
 * A book an author's page offers to discover, or a recording a narrator's page does, connected:
 * opened from its « À découvrir » rail. Describes it as it opens; what the reader makes of it stays
 * on the page, which can take it back.
 */
@Composable
fun AuthorWorkScreen(
    work: AuthorWork,
    item: ReleaseItem,
    author: String,
    client: DiscoverClient = DiscoverClient.live,
    /** Called on the way back when something was added from here. */
    onChanged: () -> Unit = {},
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: AuthorWorkViewModel = remember(item) { AuthorWorkViewModel(work, item, author, client) },
) {
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.describe() }
    LaunchedEffect(viewModel.namedSeriesId) { viewModel.loadSaga() }
    ReloadsOnWideChange { viewModel.saga.refresh() }
    DisposableEffect(Unit) { onDispose { if (viewModel.changedLibrary) onChanged() } }
    var pickingCover by remember(viewModel) { mutableStateOf(false) }
    if (pickingCover) com.polyforms.shiori.features.discover.ReleaseCoverPicker(
        viewModel.shown, viewModel.releaseKey, onDismiss = { pickingCover = false }, onChosen = viewModel::drawCover,
    )
    OpensBookPeople {
    PutsAway("work-$item", viewModel.shown, page = { AuthorWorkScreen(work, item, author, client, onChanged, viewModel) }) {
    AuthorWorkPage(
        onChooseCover = { pickingCover = true },
        shown = viewModel.shown,
        store = viewModel.store,
        releaseDate = viewModel.releaseDate,
        isUpcoming = viewModel.isUpcoming,
        isDescribing = viewModel.isDescribing,
        taken = viewModel.taken,
        isWished = viewModel.isWished,
        refusals = viewModel.refusals,
        onAdd = viewModel::add,
        onUndo = viewModel::undoAdd,
        onToggleWish = { viewModel.toggleWish() },
        onAwait = viewModel::awaitEdition,
        sagaVolumes = viewModel.saga.volumes(drawing = viewModel.shown),
        isCataloguingSaga = viewModel.saga.isCataloguing,
        sagaCurrentId = viewModel.saga.currentId,
        onOpenSaga = { viewModel.saga.open(viewModel.saga.destination, navigator) },
        onOpenSagaVolume = { viewModel.saga.open(ReleaseSaga.Destination.Volume(it), navigator) },
        onOpenSagaLacking = { viewModel.saga.open(ReleaseSaga.Destination.Lacking(it), navigator) },
    )
    }
    }
    viewModel.actionError?.let { ShioriAlert(L("Action impossible"), it, onDismiss = { viewModel.actionError = null }) }
}

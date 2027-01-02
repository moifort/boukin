package com.polyforms.boukin.features.friends

import com.polyforms.boukin.features.book.OpensBookPeople
import com.polyforms.boukin.features.book.PutsAway
import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.features.discover.components.pages.store
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.DiscoverClient
import com.polyforms.boukin.features.discover.ReleaseDescriber
import com.polyforms.boukin.features.discover.ReleaseItem
import com.polyforms.boukin.features.discover.ReleaseSaga
import com.polyforms.boukin.features.discover.components.organisms.filled
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.friends.components.pages.FriendWishPage
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.wishlist.release
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.features.discover.components.organisms.carried
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.components.molecules.TakenState
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import com.polyforms.boukin.shared.reportError

/**
 * A book on a friend's wishlist, on its own page: its description, asked for when it opens — the
 * shared one, already paid when the friend opened it — and what the reader makes of it: on their
 * pile, read already, or on their own wishlist. The friend's list is never theirs to change.
 */
class FriendWishViewModel(val wish: Wish, friendId: String, val friendName: String, private val client: DiscoverClient) {
    private val describer = ReleaseDescriber(wish.release) { client.describe(ReleaseItem.FriendWish(friendId, wish.id)) }

    /** The wish as the friend's list drew it, then as the server described it. */
    val releaseKey get() = describer.release.key
    fun drawCover(url: String) = describer.drawCover(url)
    val shown: Book get() = describer.release.book("wish-${wish.id}")
    val store: UnownedBookStore? get() = describer.release.store
    val isDescribing: Boolean get() = describer.isDescribing

    suspend fun describe() = describer.describe()

    /** Its saga's row, read once the server names the saga. */
    val saga = ReleaseSaga(client::sagaVolumes, client::cataloguedSagaVolumes)

    /** The saga the server names on it, which its description may only bring: the row is read again when it changes. */
    val namedSeriesId: String? get() = describer.release.series?.id

    suspend fun loadSaga() = saga.load(shown)

    /** What the "+" made of it, said in its capsule. */
    var taken by mutableStateOf<TakenState?>(null)
        private set

    /** On the reader's own wishlist, from "Envie". */
    var isWished by mutableStateOf(false)
        private set

    /** Bumped on each refusal: the hero's buttons shake. */
    var refusals by mutableIntStateOf(0)
        private set

    /** Why an action failed, for the alert; null once read. */
    var actionError by mutableStateOf<String?>(null)

    /** The book put on the shelf and the wish made here, which a second tap takes back. */
    private var bookAdded: String? = null
    private var wishId: String? = null

    /** The edition awaited from here, which its capsule pressed again gives up. */
    private var awaitedId: String? = null

    /** The book as it lands on the reader's side: what the page showed of it, recommended by the friend whose list it came from. */
    private fun draft(status: ReadingStatus, selected: BookFormat): BookDraft =
        wish.draft(status).filled(shown).carried(selected).copy(origin = BookOrigin(BookOrigin.Kind.FRIEND, friendName = friendName))

    /** "+": on the pile or among the books read; "Liste d'envies" wishes it. */
    suspend fun add(addition: UnownedBookAddition, selected: BookFormat, hidden: Boolean = false) {
        val isAudio = selected == BookFormat.AUDIOBOOK
        if (addition == UnownedBookAddition.WISHLIST) return toggleWish(selected)
        val read = addition == UnownedBookAddition.READ
        try {
            bookAdded = client.addSuggestion(draft(if (read) ReadingStatus.READ else ReadingStatus.TO_READ, selected).copy(hidden = hidden))
            taken = if (read) TakenState.Read(isAudio) else TakenState.ToRead(isAudio)
        } catch (error: Throwable) {
            refused(error)
        }
    }

    /** Awaits the book's edition in the app's language, in a format. */
    suspend fun awaitEdition(format: ReleaseFormat) {
        try {
            awaitedId = client.awaitEdition(draft(ReadingStatus.TO_READ, wish.draft(ReadingStatus.TO_READ).format), format, Wish.Origin.FRIEND).id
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

    /** "Envie": onto the reader's own wishlist, recommended by the friend, or off it again. */
    suspend fun toggleWish(selected: BookFormat = shown.format) {
        try {
            val id = wishId
            if (id != null) {
                client.removeWish(id)
                wishId = null
                isWished = false
            } else {
                wishId = client.wish(draft(ReadingStatus.TO_READ, selected), Wish.Origin.FRIEND, friendName)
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

/**
 * A book on a friend's wishlist, connected: opened from their « Liste d'envies ». Describes it as it
 * opens; what the reader makes of it stays on the page, which can take it back.
 */
@Composable
fun FriendWishScreen(
    wish: Wish,
    friendId: String,
    friendName: String,
    friendAvatar: AccountAvatar,
    client: DiscoverClient = DiscoverClient.live,
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: FriendWishViewModel = remember(friendId, wish.id) { FriendWishViewModel(wish, friendId, friendName, client) },
) {
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.describe() }
    LaunchedEffect(viewModel.namedSeriesId) { viewModel.loadSaga() }
    ReloadsOnWideChange { viewModel.saga.refresh() }
    var pickingCover by remember(viewModel) { mutableStateOf(false) }
    if (pickingCover) com.polyforms.boukin.features.discover.ReleaseCoverPicker(
        viewModel.shown, viewModel.releaseKey, onDismiss = { pickingCover = false }, onChosen = viewModel::drawCover,
    )
    OpensBookPeople {
    PutsAway("friend-wish-$friendId-${wish.id}", viewModel.shown, page = { FriendWishScreen(wish, friendId, friendName, friendAvatar, client, viewModel) }) {
    FriendWishPage(
        onChooseCover = { pickingCover = true },
        wish = viewModel.wish,
        friendName = viewModel.friendName,
        friendAvatar = friendAvatar,
        shown = viewModel.shown,
        store = viewModel.store,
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
        onOpenFriend = { navigator.push { FriendScreen(friendId, friendName, friendAvatar) } },
    )
    }
    }
    viewModel.actionError?.let { BoukinAlert(L("Action impossible"), it, onDismiss = { viewModel.actionError = null }) }
}

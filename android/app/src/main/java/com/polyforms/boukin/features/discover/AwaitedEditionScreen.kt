package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.book.OpensBookPeople
import com.polyforms.boukin.features.book.PutsAway
import com.polyforms.boukin.features.book.components.pages.RecommendationSheet
import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.features.discover.components.pages.store
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.discover.components.pages.AwaitedEditionAction
import com.polyforms.boukin.features.discover.components.pages.AwaitedEditionPage
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.influencers.Recommender
import com.polyforms.boukin.features.influencers.RecommenderPortrait
import com.polyforms.boukin.features.influencers.recommender
import com.polyforms.boukin.features.influencers.rememberRecommenderOpener
import com.polyforms.boukin.features.people.LocalKnownPeople
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.components.molecules.TakenState
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import com.polyforms.boukin.shared.reportError

/** An awaited edition's page: its description, asked for when it opens, and the saga of the reader's copy. */
class AwaitedEditionViewModel(edition: AwaitedEdition, private val client: DiscoverClient) {
    /** Its recommendation is replaced once the reader says who gave it. */
    var edition by mutableStateOf(edition)
        private set
    private val describer = ReleaseDescriber(edition.release) { client.describe(ReleaseItem.AwaitedEdition(edition.id)) }

    /** The saga of the reader's copy, else the saga the server names on the edition: its row, this edition or the copy ringed in it. */
    val saga = ReleaseSaga(client::sagaVolumes, client::cataloguedSagaVolumes)

    /** The reader's copy, read once for its saga's row. */
    private var copy: Book? = null

    /** The edition as its list drew it, then as the server described it, in the saga of the row. */
    val shown: Book
        get() {
            val book = describer.release.book("awaited-${edition.id}")
            return saga.series?.let { book.copy(series = it) } ?: book
        }

    /** The saga the server names on the edition, which its description may only bring: its row is read again when it changes. */
    val namedSeriesId: String? get() = describer.release.series?.id

    /** Where it is ordered, which its description may only bring. */
    val store: UnownedBookStore? get() = describer.release.store
    val storeAnswer: StoreAnswer get() = describer.storeAnswer
    val isDescribing: Boolean get() = describer.isDescribing
    val releaseKey: String get() = describer.release.key

    fun drawCover(url: String) = describer.drawCover(url)

    var added by mutableStateOf(false)
        private set
    var taken by mutableStateOf<TakenState?>(null)
        private set
    var isWished by mutableStateOf(false)
        private set
    var refusals by mutableStateOf(0)
        private set
    private var bookAdded: String? = null
    private var wishId: String? = null

    /** Why adding it or giving it up failed, for the alert; null once read. */
    var actionError by mutableStateOf<String?>(null)

    suspend fun describe() = describer.describe()

    /**
     * The reader's copy, then its saga's row off the catalogue already built; the saga named on the
     * edition when no copy is on the reader's shelf — one awaited from a scan, or at a friend's.
     * Nothing when neither can be read, the page whole without it.
     */
    suspend fun loadSaga() {
        if (copy == null) edition.bookId?.let { bookId -> copy = runCatching { client.book(bookId) }.getOrNull() }
        saga.load(describer.release.book("awaited-${edition.id}"), copy)
    }

    /** No longer awaited, given up from the page itself. Says whether it went; a failure is said in the alert. */
    suspend fun stopAwaiting(): Boolean = try {
        client.stopAwaiting(edition.id)
        true
    } catch (error: Throwable) {
        if (isCancellation(error)) throw error
        refusals += 1
        actionError = reportError(error)
        false
    }

    /**
     * Records who recommended it; null forgets them. Answers null once saved, or what the sheet,
     * which stays open, says of the failure. The rest of the page stays as described.
     */
    suspend fun setRecommendation(recommendation: BookRecommendation?): String? = try {
        val updated = client.setRecommendation(edition.id, recommendation)
        edition = edition.copy(recommendation = updated.recommendation, recommendedBy = updated.recommendedBy)
        null
    } catch (error: Throwable) {
        if (isCancellation(error)) throw error
        reportError(error)
    }

    /** Onto the pile as shown, or read already. */
    suspend fun add(addition: UnownedBookAddition = UnownedBookAddition.PILE, hidden: Boolean = false) {
        if (addition == UnownedBookAddition.WISHLIST) return toggleWish()
        try {
            var draft = edition.draft(shown).copy(hidden = hidden)
            if (addition == UnownedBookAddition.READ) draft = draft.copy(status = ReadingStatus.READ)
            bookAdded = client.addSuggestion(draft)
            val isAudio = edition.format == ReleaseFormat.AUDIOBOOK
            taken = if (addition == UnownedBookAddition.READ) TakenState.Read(isAudio) else TakenState.ToRead(isAudio)
            added = true
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            refusals += 1
            actionError = reportError(error)
        }
    }

    /** The capsule pressed again: the edition leaves the shelf. */
    suspend fun undoAdd() {
        try {
            bookAdded?.let { client.deleteBook(it) }
            bookAdded = null
            taken = null
            added = false
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            refusals += 1
            actionError = reportError(error)
        }
    }

    /** "Envies": onto the wishlist, or off it again. */
    suspend fun toggleWish() {
        try {
            val id = wishId
            if (id != null) {
                client.removeWish(id)
                wishId = null
                isWished = false
            } else {
                wishId = client.wish(edition.draft(shown), Wish.Origin.DISCOVERY, null)
                isWished = true
            }
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            refusals += 1
            actionError = reportError(error)
        }
    }
}

/**
 * An awaited edition, connected: opened from the home page, Actu, the wishlist, an author's page or
 * a book's. Describes it as it opens. Giving it up is the opener's when it holds the list the
 * edition leaves and passes `onStop`; otherwise the screen gives it up itself, and the lists read it
 * again on the notice the call posts.
 */
@Composable
fun AwaitedEditionScreen(
    edition: AwaitedEdition,
    client: DiscoverClient = DiscoverClient.live,
    coverClient: ReleaseCoverClient = ReleaseCoverClient.live,
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: AwaitedEditionViewModel = remember(edition.id) { AwaitedEditionViewModel(edition, client) },
    portrait: RecommenderPortrait = remember(edition.id) { RecommenderPortrait() },
    onStop: (() -> Unit)? = null,
) {
    val navigator = currentNavigator
    var choosesCover by remember { mutableStateOf(false) }
    var editsRecommendation by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { viewModel.describe() }
    LaunchedEffect(viewModel.namedSeriesId) { viewModel.loadSaga() }
    ReloadsOnWideChange {
        viewModel.loadSaga()
        viewModel.saga.refresh()
    }
    val known = LocalKnownPeople.current
    val openRecommender = rememberRecommenderOpener(portrait)
    val recommender = viewModel.edition.recommender
    LaunchedEffect(recommender) {
        known?.recognize(listOf(viewModel.edition.recommendedBy))
        portrait.load(recommender?.accountName)
    }
    // Taken up again, the page that opened it may be gone: it stops the wait itself.
    OpensBookPeople {
    PutsAway("awaited-${edition.id}", viewModel.shown, page = { AwaitedEditionScreen(edition, client, coverClient, viewModel, portrait) }) {
    AwaitedEditionPage(
        edition = viewModel.edition,
        shown = viewModel.shown,
        store = viewModel.store,
        storeAnswer = viewModel.storeAnswer,
        isDescribing = viewModel.isDescribing,
        added = viewModel.added,
        taken = viewModel.taken,
        refusals = viewModel.refusals,
        sagaVolumes = viewModel.saga.volumes(drawing = viewModel.shown),
        isCataloguingSaga = viewModel.saga.isCataloguing,
        sagaCurrentId = viewModel.saga.currentId,
        recommenderAvatar = known?.avatar(viewModel.edition.recommendedBy),
        recommenderPortrait = portrait.url,
    ) { action ->
        when (action) {
            AwaitedEditionAction.Close -> navigator.pop()
            is AwaitedEditionAction.Add -> viewModel.add(action.addition, action.hidden)
            AwaitedEditionAction.UndoAdd -> viewModel.undoAdd()
            AwaitedEditionAction.StopAwaiting -> if (onStop != null) {
                onStop()
                navigator.pop()
            } else if (viewModel.stopAwaiting()) {
                navigator.pop()
            }
            is AwaitedEditionAction.OpenVolume -> viewModel.saga.open(ReleaseSaga.Destination.Volume(action.book), navigator)
            is AwaitedEditionAction.OpenLacking -> viewModel.saga.open(ReleaseSaga.Destination.Lacking(action.volume), navigator)
            AwaitedEditionAction.OpenSaga -> viewModel.saga.open(viewModel.saga.destination, navigator)
            AwaitedEditionAction.ChooseCover -> choosesCover = true
            AwaitedEditionAction.EditRecommendation -> editsRecommendation = true
            is AwaitedEditionAction.OpenRecommender -> openRecommender(action.recommender.resolved(Recommender.friendsKept))
        }
    }
    }
    }
    if (choosesCover) {
        ReleaseCoverPicker(viewModel.shown, viewModel.releaseKey, onDismiss = { choosesCover = false }, client = coverClient, onChosen = viewModel::drawCover)
    }
    if (editsRecommendation) {
        RecommendationSheet(viewModel.edition.recommendation, onDismiss = { editsRecommendation = false }, onSave = viewModel::setRecommendation)
    }
    viewModel.actionError?.let { BoukinAlert(L("Action impossible"), it, onDismiss = { viewModel.actionError = null }) }
}

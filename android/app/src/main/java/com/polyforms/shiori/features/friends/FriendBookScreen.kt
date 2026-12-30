package com.polyforms.shiori.features.friends

import kotlinx.coroutines.MainScope
import com.polyforms.shiori.shared.components.molecules.PutAwayToolbarItem
import com.polyforms.shiori.features.book.PutsAway
import com.polyforms.shiori.shared.platform.ReloadsOnWideChange
import com.polyforms.shiori.shared.DiscoveryTip
import com.polyforms.shiori.shared.shell.DiscoveryTipHost
import com.polyforms.shiori.features.series.SeriesOpening
import com.polyforms.shiori.features.book.FriendOpinions
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.polyforms.shiori.features.authors.AuthorScreen
import com.polyforms.shiori.features.book.BookScreen
import com.polyforms.shiori.features.discover.AnnouncedVolumeScreen
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedEditionScreen
import com.polyforms.shiori.features.discover.DiscoveryVolume
import com.polyforms.shiori.features.discover.EditionOffer
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.SagaDiscovery
import com.polyforms.shiori.features.discover.editionLanguage
import com.polyforms.shiori.features.friends.components.pages.FriendBookAction
import com.polyforms.shiori.features.friends.components.pages.FriendBookPage
import com.polyforms.shiori.features.narrators.NarratorScreen
import com.polyforms.shiori.features.series.SeriesFriend
import com.polyforms.shiori.features.series.SeriesScreen
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.DiscoveredVolume
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.SeriesStripItem
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.copyOf
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.LoadingScreen
import com.polyforms.shiori.shared.platform.ScreenBar
import com.polyforms.shiori.features.friends.components.organisms.FriendToolbarTag
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import java.time.LocalDate

/**
 * A friend's book: the book itself, whether Audible sells it, what may be awaited of it in the
 * app's language, and what the reader took of it.
 */
/**
 * The volumes a book's series row holds: the friend's, heard or read as the book is, since a saga
 * held both ways is two sagas; empty when the book is not among them, and the row then holds it alone.
 */
internal fun railVolumes(book: Book, volumes: List<Book>): List<Book> {
    val heard = book.format == BookFormat.AUDIOBOOK
    val kept = volumes.filter { (it.format == BookFormat.AUDIOBOOK) == heard }
    return if (kept.any { it.id == book.id }) kept else emptyList()
}

/**
 * The series row of a friend's book: the saga's spine with the friend's volumes in place, as the
 * saga's screen lists it, then those they hold off it. The book alone stands for theirs when it is
 * not among them.
 */
internal fun friendSagaRow(book: Book, shelf: FriendSagaShelf): List<SeriesStripItem> {
    val held = railVolumes(book, shelf.volumes)
    if (held.isEmpty() && shelf.spine.isEmpty()) return emptyList()
    return SeriesStripItem.sagaRow(
        owned = held.ifEmpty { listOf(book) },
        spine = shelf.spine,
        currentYear = LocalDate.now().year,
        language = book.language,
        catalogedAt = shelf.catalogedAt,
    )
}

class FriendBookViewModel(
    val friendId: String,
    val bookId: String,
    private val client: FriendsClient,
    private val scope: CoroutineScope,
    /** The friend's book as the list that opened the page holds it. */
    seed: Book? = null,
    /** Off in tests, which must neither read nor leave a snapshot on disk. */
    caching: Boolean = true,
) {
    private val cache = if (caching) SnapshotCache("friend-book-$friendId-$bookId", 1, FriendBook.serializer()) else null

    /**
     * The page opened on the cover that was tapped, as the friend's shelf lists it, while the book
     * itself is on its way: its hero stands, and nothing that depends on the rest is offered yet.
     */
    var isPartial by mutableStateOf(false)
        private set

    var entry by mutableStateOf(
        cache?.read() ?: seed?.takeIf { it.id == bookId && it.authors.isNotEmpty() }?.let {
            isPartial = true
            FriendBook(it, inLibrary = false)
        },
    )
        private set
    var isLoading by mutableStateOf(true)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set

    /** What the reader just did with it from the hero's first button. */
    var added by mutableStateOf<CopiedStatus?>(null)
        private set
    var wished by mutableStateOf(false)
        private set

    /** The wish made here, which "Envies" tapped again takes back. */
    private var wishId: String? = null

    /**
     * Whether Audible sells it: until it answers, the reader may still take it heard — save a drawn
     * story, taken heard only once Audible is known to sell it.
     */
    var audio by mutableStateOf<AudioAvailability?>(null)
        private set
    var offer by mutableStateOf(EditionOffer())
        private set
    var addFailed by mutableStateOf<String?>(null)

    /** The awaits sent and not answered yet: giving one up waits for the server's id. */
    private val awaiting = mutableMapOf<ReleaseFormat, Deferred<AwaitedEdition?>>()

    fun drawCover(url: String) {
        val current = entry ?: return
        val updated = current.copy(book = current.book.copy(coverURL = url))
        entry = updated
        scope.launch(Dispatchers.IO) { cache?.write(updated) }
    }

    suspend fun load() {
        isLoading = true
        errorMessage = null
        try {
            val fetched = client.book(friendId, bookId)
            entry = fetched
            // Whatever the server answers is the whole book.
            isPartial = false
            if (fetched != null) scope.launch(Dispatchers.IO) { cache?.write(fetched) } else cache?.forget()
        } catch (error: Throwable) {
            if (!isCancellation(error)) {
                val message = reportError(error)
                if (entry == null || isPartial) {
                    entry = null
                    isPartial = false
                    errorMessage = message
                }
            }
        }
        isLoading = false
    }

    suspend fun loadAudio() {
        try {
            audio = client.audio(friendId, bookId)
        } catch (error: Throwable) {
            if (!isCancellation(error)) reportError(error)
        }
    }

    /** What the friends said of the story, the reader's own note among them, for the conversation at the foot of the page. */
    var opinions by mutableStateOf(FriendOpinions())
        private set

    /** After the book: the page draws without them, and a failure leaves the friend's own words, which the book carries. */
    suspend fun loadOpinions() {
        opinions = runCatching { client.opinions(friendId, bookId) }.getOrNull() ?: return
    }

    /**
     * The book's saga in reading order for its series row: every volume of its catalogue, the
     * friend's in place of theirs. Empty until it comes, and the row then holds the book alone.
     */
    var sagaVolumes by mutableStateOf<List<SeriesStripItem>>(emptyList())
        private set

    /** After the book, never blocking it: its saga's volumes, the friend's heard or read as this one is. A failure leaves the book alone on its row. */
    suspend fun loadSagaVolumes() {
        val book = entry?.book ?: return
        val series = book.series ?: return
        try {
            val shelf = client.sagaVolumes(friendId, series.id)
            mySagaVolumes = shelf.mine
            sagaVolumes = friendSagaRow(book, shelf)
        } catch (error: Throwable) {
            if (!isCancellation(error)) reportError(error)
        }
    }

    /** The reader's own volumes of the saga. */
    private var mySagaVolumes: List<Book> = emptyList()

    /** Where a volume the friend lacks leads: the reader's own copy when they hold it, else its page. */
    fun destinationOfLacking(volume: DiscoveredVolume): FriendLackingVolume? {
        val book = entry?.book ?: return null
        val series = book.series ?: return null
        mySagaVolumes.copyOf(volume, heard = book.format == BookFormat.AUDIOBOOK)?.let { return FriendLackingVolume.Mine(it) }
        val edition = book.copy(language = series.editionLanguage ?: book.language)
        return FriendLackingVolume.Unowned(DiscoveryVolume(SagaDiscovery.holding(edition, series, mySagaVolumes.size), volume))
    }

    suspend fun loadOffer() {
        try {
            offer = client.offer(friendId, bookId) ?: EditionOffer()
        } catch (error: Throwable) {
            if (!isCancellation(error)) reportError(error)
        }
    }

    /** Onto the reader's shelf, in the format they take it in. True once it is. */
    suspend fun add(status: CopiedStatus, format: BookFormat, hidden: Boolean = false): Boolean = try {
        client.addBook(friendId, bookId, status, format, hidden)
        added = status
        true
    } catch (error: Throwable) {
        if (!isCancellation(error)) addFailed = reportError(error)
        false
    }

    /** "Envies": onto the wish list, or off it again on a second tap. Shown at once, back if the server refused. */
    suspend fun wish(format: ReleaseFormat = ReleaseFormat.BOOK) {
        val wasWished = wished
        wished = !wasWished
        try {
            if (wasWished) {
                wishId?.let { client.removeWish(it) }
                wishId = null
            } else {
                wishId = client.wish(friendId, bookId, format)
            }
        } catch (error: Throwable) {
            wished = wasWished
            if (!isCancellation(error)) addFailed = reportError(error)
        }
    }

    /** Shown awaited at once; the server's answer replaces the line when it comes. */
    fun awaitEdition(format: ReleaseFormat) {
        val book = entry?.book ?: return
        val pending = AwaitedEdition.pending(format, book)
        offer = offer.copy(awaited = offer.awaited + pending)
        awaiting[format] = scope.async {
            try {
                val edition = client.awaitEdition(friendId, bookId, format)
                // Unless the reader gave it up meanwhile.
                if (offer.awaited.any { it.id == pending.id }) offer = offer.copy(awaited = offer.awaited.map { if (it.id == pending.id) edition else it })
                edition
            } catch (error: Throwable) {
                offer = offer.copy(awaited = offer.awaited.filter { it.id != pending.id })
                if (!isCancellation(error)) addFailed = reportError(error)
                null
            } finally {
                awaiting.remove(format)
            }
        }
    }

    suspend fun stopAwaiting(edition: AwaitedEdition) {
        var target = edition
        awaiting[edition.format]?.let { pending ->
            offer = offer.copy(awaited = offer.awaited.filter { it.id != edition.id })
            target = pending.await() ?: return
        }
        try {
            client.stopAwaiting(target.id)
            offer = offer.copy(awaited = offer.awaited.filter { it.id != target.id })
        } catch (error: Throwable) {
            if (!isCancellation(error)) addFailed = reportError(error)
        }
    }
}

/**
 * A friend's book, connected: loads it, what Audible sells and what may be awaited of it, takes
 * it onto the reader's shelf from the hero's first button, pushes its saga.
 */
@Composable
fun FriendBookScreen(
    friendId: String,
    bookId: String,
    friendName: String,
    onAdded: () -> Unit = {},
    /** Opened from the friend's recommendation: their words lead the comments. */
    isRecommended: Boolean = false,
    client: FriendsClient = FriendsClient.live,
    /** The cover that was tapped, as the friend's list holds it: the hero stands on it while the book comes. */
    seed: Book? = null,
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: FriendBookViewModel = remember(friendId, bookId) { FriendBookViewModel(friendId, bookId, client, MainScope(), seed) },
) {
    val scope = rememberCoroutineScope()
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(Unit) { viewModel.loadAudio() }
    LaunchedEffect(Unit) { viewModel.loadOffer() }
    LaunchedEffect(Unit) { viewModel.loadOpinions() }
    // "Audible uniquement" switched, an import: what may be had or awaited may have changed.
    ReloadsOnWideChange {
        viewModel.load()
        viewModel.loadAudio()
        viewModel.loadOffer()
        viewModel.loadSagaVolumes()
    }
    // Once the book names its saga, the cache's or the server's.
    LaunchedEffect(viewModel.entry?.book?.series?.id) { viewModel.loadSagaVolumes() }

    DiscoveryTipHost(if (viewModel.isPartial) emptyList() else listOf(DiscoveryTip.AWAIT_AUDIO_TO_ADD), Modifier.background(Shiori.colors.groupedBackground)) {
        PutsAway(
            "friend-$friendId-$bookId",
            viewModel.entry?.book,
            page = { FriendBookScreen(friendId, bookId, friendName, onAdded, isRecommended, client, viewModel = viewModel) },
        ) {
        var choosing by remember(bookId) { mutableStateOf(false) }
        val entry = viewModel.entry
        if (choosing && entry != null) com.polyforms.shiori.features.discover.ReleaseCoverPicker(
            entry.book, null, onDismiss = { choosing = false }, onChosen = viewModel::drawCover,
        )
        val errorMessage = viewModel.errorMessage
        when {
            viewModel.isLoading && entry == null -> LoadingScreen()
            entry != null -> FriendBookPage(
                entry,
                friendName,
                viewModel.added,
                viewModel.offer.awaited,
                formats = entry.book.format.takenAs(viewModel.audio),
                awaitable = viewModel.offer.awaitable,
                awaitFormats = viewModel.offer.formats,
                wished = viewModel.wished,
                isRecommended = isRecommended,
                friendId = viewModel.friendId,
                opinions = viewModel.opinions,
                sagaVolumes = viewModel.sagaVolumes,
                isCompleting = viewModel.isPartial,
            ) { action ->
                when (action) {
                    FriendBookAction.OpenSeries -> entry.book.series?.let { series ->
                        navigator.push { SeriesScreen(series.id, friend = SeriesFriend(friendId, friendName), opening = SeriesOpening.of(entry.book)) }
                    }
                    // Offered as Découvrir offers a friend's loved author.
                    is FriendBookAction.OpenVolume -> navigator.push { FriendBookScreen(friendId, action.volume.id, friendName, client = client) }
                    // Added from its page, it opens as the reader's own from then on.
                    is FriendBookAction.OpenLacking -> viewModel.destinationOfLacking(action.volume)?.let { lacking ->
                        navigator.push(onPop = { scope.launch { viewModel.loadSagaVolumes() } }) {
                            when (lacking) {
                                is FriendLackingVolume.Mine -> BookScreen(lacking.book.id, seed = lacking.book)
                                is FriendLackingVolume.Unowned -> AnnouncedVolumeScreen(lacking.volume.saga, lacking.volume.volume)
                            }
                        }
                    }
                    is FriendBookAction.OpenAuthor -> navigator.push { AuthorScreen(action.author.key, action.author.name, isOffered = true) }
                    is FriendBookAction.OpenNarrator -> navigator.push { NarratorScreen(action.narrator.key, action.narrator.name) }
                    is FriendBookAction.OpenAwaited -> navigator.push {
                        AwaitedEditionScreen(action.edition) { scope.launch { viewModel.stopAwaiting(action.edition) } }
                    }
                    FriendBookAction.OpenFriend -> navigator.push { FriendScreen(friendId, friendName, entry.ownerAvatar) }
                    is FriendBookAction.OpenCommenter -> navigator.push {
                        FriendScreen(action.opinion.friendId, action.opinion.friendName, action.opinion.avatar)
                    }
                    is FriendBookAction.StopAwaiting -> viewModel.stopAwaiting(action.edition)
                    is FriendBookAction.Add -> if (viewModel.add(action.status, action.format, action.hidden)) onAdded()
                    is FriendBookAction.AwaitEdition -> viewModel.awaitEdition(action.format)
                    is FriendBookAction.Wish -> viewModel.wish(action.format)
                }
            }
            errorMessage != null -> FailureState(L("Livre indisponible"), errorMessage) { viewModel.load() }
            else -> EmptyState("book.closed", L("Livre introuvable"), L("Ce livre n'est plus partagé."))
        }
        // Whose book it is, in the bar beside Back rather than over the cover: the bar's own glass,
        // at its buttons' height.
        ScreenBar {
            PutAwayToolbarItem()
            entry?.let { shown ->
                if (!viewModel.isPartial) com.polyforms.shiori.features.discover.components.organisms.UnownedBookActionsMenu(
                    onChooseCover = { choosing = true }, book = shown.book, place = com.polyforms.shiori.features.book.ReportPlace.FRIEND,
                )
                // A tap opens the friend's own page.
                FriendToolbarTag(friendName, shown.ownerAvatar, Modifier.semantics { contentDescription = L("Chez %@", friendName) }) {
                    navigator.push { FriendScreen(friendId, friendName, shown.ownerAvatar) }
                }
            }
        }
        }
    }
    viewModel.addFailed?.let { ShioriAlert(L("Ajout impossible"), it, onDismiss = { viewModel.addFailed = null }) }
}

package com.polyforms.boukin.features.book

import kotlinx.coroutines.MainScope
import com.polyforms.boukin.shared.components.molecules.PutAwayToolbarItem
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.discoveryTipTarget
import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import com.polyforms.boukin.features.friends.FriendScreen
import com.polyforms.boukin.features.influencers.Recommender
import com.polyforms.boukin.features.influencers.RecommenderPortrait
import com.polyforms.boukin.features.influencers.rememberRecommenderOpener
import com.polyforms.boukin.features.people.LocalKnownPeople
import com.polyforms.boukin.features.series.SeriesOpening
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import com.polyforms.boukin.shared.components.molecules.HeartBurst
import com.polyforms.boukin.features.friends.Friend
import com.polyforms.boukin.features.friends.components.pages.RecommendToFriendSheet
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.platform.bottomCovered

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.WindowInsets
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.authors.AuthorScreen
import com.polyforms.boukin.features.book.components.organisms.BookActionsMenu
import com.polyforms.boukin.features.book.components.organisms.BookMenuAction
import com.polyforms.boukin.features.book.components.pages.BookEditSheet
import com.polyforms.boukin.features.book.components.pages.BookField
import com.polyforms.boukin.features.book.components.pages.BookPage
import com.polyforms.boukin.features.book.components.pages.HeroListening
import com.polyforms.boukin.features.listening.ListeningButtonState
import com.polyforms.boukin.features.listening.ListeningTitle
import com.polyforms.boukin.features.listening.LocalAudiblePlayer
import com.polyforms.boukin.features.listening.press
import com.polyforms.boukin.features.book.components.pages.CoverPickerSheet
import com.polyforms.boukin.features.book.components.pages.FieldEditSheet
import com.polyforms.boukin.features.book.components.pages.GenreEditSheet
import com.polyforms.boukin.features.book.components.pages.GiftSheet
import com.polyforms.boukin.features.book.components.pages.RatingPromptSheet
import com.polyforms.boukin.features.book.components.pages.ReadingProgressSheet
import com.polyforms.boukin.features.book.components.pages.RecommendationSheet
import com.polyforms.boukin.features.book.components.pages.SeriesJoinSheet
import com.polyforms.boukin.features.discover.AwaitedApi
import com.polyforms.boukin.features.discover.AnnouncedVolumeScreen
import com.polyforms.boukin.features.discover.AwaitedEditionScreen
import com.polyforms.boukin.features.discover.SagaDiscovery
import com.polyforms.boukin.features.discover.SagaReleases
import com.polyforms.boukin.features.narrators.NarratorScreen
import com.polyforms.boukin.features.search.RecentlyViewed
import com.polyforms.boukin.features.series.SeriesScreen
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.DataChanges
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.GeneratingPillHost
import com.polyforms.boukin.shared.components.molecules.MessageComposer
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/** The bubbles a book's page may show, the first whose button is there. */
private val BookTips = listOf(DiscoveryTip.LISTEN, DiscoveryTip.AWAIT_TRANSLATION, DiscoveryTip.AWAIT_AUDIO)

/** One of the reader's books, pushed from anywhere: its page, its sheets, its writes. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun BookScreen(
    bookId: String,
    onChanged: (Book) -> Unit = {},
    onDeleted: (String) -> Unit = {},
    client: BookClient = BookClient.live,
    /** The row the page was opened from, as a list holds it: drawn on the first frame — cover, title, author, status — while the record comes. */
    seed: Book? = null,
    /** The book as a Home card holds it: its hero, and nothing of what the reader set on it. */
    card: Book? = null,
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: BookViewModel = remember(bookId) { BookViewModel(bookId, client, MainScope(), seed = seed, card = card) },
    portrait: RecommenderPortrait = remember(bookId) { RecommenderPortrait() },
) {
    val scope = rememberCoroutineScope()
    val navigator = currentNavigator
    var sheet by remember { mutableStateOf<Sheet?>(null) }
    var composingNote by remember { mutableStateOf(false) }
    // The reader's friends, whom a book read may be recommended to.
    var friends by remember { mutableStateOf<List<Friend>>(emptyList()) }
    // The friends this book went to already, read as the picker opens.
    var recommendedTo by remember { mutableStateOf<Set<String>>(emptySet()) }
    var showRecommendToFriend by remember { mutableStateOf(false) }
    // How many times the book was just hearted: each one a burst of hearts.
    var heartBursts by remember { mutableIntStateOf(0) }
    var wasFavorite by remember { mutableStateOf<Boolean?>(null) }
    LaunchedEffect(viewModel.book?.favorite) {
        val favorite = viewModel.book?.favorite
        if (favorite == true && wasFavorite == false) heartBursts++
        wasFavorite = favorite
    }
    // Whose face goes beside the words of whoever recommended or gave the book.
    val known = LocalKnownPeople.current
    val openRecommender = rememberRecommenderOpener(portrait)
    val recommendedBy = viewModel.book?.recommendation?.recommenderName
    val givenBy = viewModel.book?.gift?.giverName
    LaunchedEffect(recommendedBy) { portrait.load(recommendedBy) }
    LaunchedEffect(recommendedBy, givenBy) { known?.recognize(listOf(recommendedBy, givenBy)) }
    // The Audible player, in a build that carries it.
    val player = LocalAudiblePlayer.current

    fun run(operation: suspend () -> Unit) {
        scope.launch {
            operation()
            viewModel.book?.let(onChanged)
        }
    }
    suspend fun failure(saved: Boolean): String? {
        viewModel.book?.let(onChanged)
        if (saved) return null
        val message = viewModel.errorMessage ?: L("Enregistrement impossible")
        viewModel.dismissError()
        return message
    }

    LaunchedEffect(bookId) {
        RecentlyViewed().remember(bookId)
        viewModel.load()
        // The description first: it is what names a shelf book's saga.
        if (viewModel.describeIfAwaiting()) viewModel.book?.let(onChanged)
        viewModel.loadSagaVolumes()
    }
    LaunchedEffect(bookId) { viewModel.loadOffer() }
    LaunchedEffect(bookId) { viewModel.loadFriendOpinions() }
    // Who a book read may go to: a convenience, so a failed read offers no recommendation rather than an error.
    LaunchedEffect(bookId) { friends = runCatching { client.friends() }.getOrDefault(emptyList()) }

    // A book read and shared, for a reader with at least one friend.
    fun canRecommend(book: Book) = book.status == ReadingStatus.READ && !book.hidden && friends.isNotEmpty()

    // The picker opens at once; the friends the book went to already grey as soon as the server says.
    fun openRecommendToFriend() {
        showRecommendToFriend = true
        scope.launch { runCatching { client.recommendedTo(bookId) }.getOrNull()?.let { recommendedTo = it.toSet() } }
    }
    LaunchedEffect(bookId) { AwaitedApi.didChange.collect { viewModel.loadOffer() } }
    LaunchedEffect(bookId) {
        DataChanges.notices.collect { change ->
            // A lacking volume's page found a cover: the saga row takes it back.
            if (change is com.polyforms.boukin.shared.DataChange.SeriesChange && change.id == viewModel.book?.series?.id) viewModel.loadSagaVolumes()
        }
    }
    ReloadsOnWideChange {
        viewModel.refresh()
        viewModel.loadOffer()
        viewModel.refreshSagaVolumes()
    }

    DiscoveryTipHost(BookTips, Modifier.background(Boukin.colors.groupedBackground)) {
        PutsAway("book-$bookId", viewModel.book, page = { BookScreen(bookId, onChanged, onDeleted, client, viewModel = viewModel, portrait = portrait) }) {
        val book = viewModel.book
        when {
            book != null -> {
                androidx.compose.runtime.CompositionLocalProvider(
                    com.polyforms.boukin.shared.components.molecules.LocalCommunityRating provides CommunityRatingSources.owned,
                ) {
                    BookPage(
                        book = book,
                        isSaving = viewModel.isSaving,
                        refusals = viewModel.refusals,
                        onSetStatus = { status -> run { viewModel.setStatus(status) } },
                        onRate = { sheet = Sheet.Rating },
                        onOpenSeries = { book.series?.let { s -> navigator.push { SeriesScreen(s.id, opening = SeriesOpening.of(book)) } } },
                        onEdit = { sheet = Sheet.Edit },
                        onEditGenre = { sheet = Sheet.Genre },
                        onEditRecommendation = { sheet = Sheet.Recommendation },
                        onEditGift = { sheet = Sheet.Gift },
                        onOpenRecommender = { name -> openRecommender(Recommender.named(name, friends.ifEmpty { Recommender.friendsKept })) },
                        recommenderAvatar = known?.avatar(recommendedBy),
                        recommenderPortrait = portrait.url,
                        giverAvatar = known?.avatar(givenBy),
                        onOpenFriend = { opinion -> navigator.push { FriendScreen(opinion.friendId, opinion.friendName, opinion.avatar) } },
                        onEditNote = { composingNote = true },
                        onEditField = { sheet = Sheet.Field(it) },
                        onOpenProgress = { sheet = Sheet.Progress },
                        seriesVolumes = viewModel.sagaVolumes.map { item ->
                            if (item is SeriesStripItem.Owned && item.book.id == book.id) SeriesStripItem.Owned(book) else item
                        },
                        isCataloguingSaga = viewModel.isCataloguingSaga,
                        onOpenVolume = { volume -> navigator.push { BookScreen(volume.id, client = client, seed = volume) } },
                        onOpenAuthor = { author -> navigator.push { AuthorScreen(author.key, author.name) } },
                        onOpenNarrator = { narrator -> navigator.push { NarratorScreen(narrator.key, narrator.name) } },
                        awaited = viewModel.offer.awaited,
                        onOpenAwaited = { edition -> navigator.push { AwaitedEditionScreen(edition) { scope.launch { viewModel.stopAwaiting(edition) } } } },
                        onStopAwaiting = { edition -> scope.launch { viewModel.stopAwaiting(edition) } },
                        isComposingNote = composingNote,
                        onOpenLacking = { volume ->
                            book.series?.let { series ->
                                val saga = sagaHolding(book, series, viewModel.ownedVolumeCount)
                                navigator.push { AnnouncedVolumeScreen(saga, volume) }
                            }
                        },
                        // The play button of an Audible audiobook: it leads the hero, the state as the
                        // player says it. Android keeps no download (Audible refuses it), so no tag.
                        listening = ListeningButtonState.of(book, player)?.let { HeroListening(it.title, it.symbol, it.isQueueable) },
                        onListen = { ListeningButtonState.of(book, player)?.let { state -> player?.press(state, book) } },
                        // « À la suite »: first in the player's queue, at the head of "En cours" when under way.
                        onQueueNext = ListeningTitle.of(book)?.let { title ->
                            {
                                player?.queuedNext(title.asin)
                                run { viewModel.queueNext() }
                            }
                        },
                        isDownloaded = false,
                        onRecommendToFriend = if (canRecommend(book)) ({ openRecommendToFriend() }) else null,
                        hasRecommended = viewModel.hasRecommended,
                        friendOpinions = viewModel.friendOpinions,
                        completion = viewModel.completion,
                    )
                }
                // Back puts the note away, as cancelling it does.
                BackHandler(enabled = composingNote) { composingNote = false }
                // Above the tab bar and the title playing while the keyboard is down, as iOS insets it over them.
                val keyboardUp = WindowInsets.isImeVisible
                AnimatedVisibility(
                    composingNote,
                    Modifier.align(Alignment.BottomCenter)
                        .then(if (keyboardUp) Modifier else Modifier.padding(bottom = bottomCovered())),
                    enter = slideInVertically { it } + fadeIn(),
                    exit = slideOutVertically { it } + fadeOut(),
                ) {
                    Box(Modifier.background(Boukin.colors.groupedBackground.copy(alpha = 0.95f))) {
                        MessageComposer(
                            current = book.note,
                            maxLength = NOTE_MAX_LENGTH,
                            onCancel = { composingNote = false },
                            onSend = { note ->
                                scope.launch {
                                    if (viewModel.setNote(note)) composingNote = false
                                    viewModel.book?.let(onChanged)
                                }
                            },
                        )
                    }
                }
            }
            viewModel.isLoading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else -> Box(Modifier.fillMaxSize().statusBarsPadding(), contentAlignment = Alignment.Center) {
                EmptyState("book.closed", L("Livre introuvable"), viewModel.errorMessage ?: L("Ce livre n'est plus dans votre bibliothèque."))
            }
        }
        GeneratingPillHost(viewModel.isDescribing)
        ScreenBar {
            PutAwayToolbarItem()
            book?.let { current ->
                // A card does not say whether the book is a favourite: the heart waits for the record.
                if (!viewModel.awaitsFavorite) Box {
                    ToolbarIconButton(
                        if (current.favorite) L("Retirer des favoris") else L("Ajouter aux favoris"),
                        if (current.favorite) "heart.fill" else "heart",
                    ) { run { viewModel.setFavorite(!current.favorite) } }
                    // Hearted: hearts fly from the heart in the bar.
                    if (heartBursts > 0) {
                        key(heartBursts) {
                            Box(Modifier.matchParentSize().wrapContentSize(unbounded = true).size(420.dp)) { HeartBurst() }
                        }
                    }
                }
                // The menu edits, shares and deletes the whole record: not over the row's worth the page opened on.
                if (!viewModel.isPartial) BookActionsMenu(current, viewModel.offer, Modifier.discoveryTipTarget(viewModel.offer.tips), canRecommend = canRecommend(current)) { action ->
                    when (action) {
                        BookMenuAction.Edit -> sheet = Sheet.Edit
                        BookMenuAction.ChooseCover -> sheet = Sheet.Cover
                        BookMenuAction.JoinSeries -> sheet = Sheet.JoinSeries
                        BookMenuAction.Recommend -> sheet = Sheet.Recommendation
                        BookMenuAction.RecordGift -> sheet = Sheet.Gift
                        BookMenuAction.RecommendToFriend -> openRecommendToFriend()
                        is BookMenuAction.AwaitEdition -> viewModel.awaitEdition(action.format)
                        is BookMenuAction.StopAwaiting -> scope.launch { viewModel.stopAwaiting(action.edition) }
                        is BookMenuAction.SetStatus -> run { viewModel.setStatus(action.status) }
                        BookMenuAction.ToggleHidden -> run { viewModel.setHidden(!current.hidden) }
                        BookMenuAction.Delete -> scope.launch {
                            if (viewModel.delete()) {
                                onDeleted(bookId)
                                navigator.pop()
                            }
                        }
                    }
                }
            }
        }
        }
    }

    val book = viewModel.book
    val dismiss = { sheet = null }
    if (book != null) {
        when (val current = sheet) {
            Sheet.Edit -> BookEditSheet(book, { runCatching { client.vocabulary() }.getOrNull() }, dismiss) { correction, status, rating ->
                failure(viewModel.save(correction, rating, status))
            }
            Sheet.Genre -> GenreEditSheet(book, { runCatching { client.subgenres() }.getOrDefault(emptyList()) }, dismiss) { correction ->
                failure(viewModel.save(correction, book.rating))
            }
            Sheet.JoinSeries -> SeriesJoinSheet(book, { runCatching { client.vocabulary() }.getOrNull() }, dismiss) { correction ->
                failure(viewModel.save(correction, book.rating))
            }
            Sheet.Recommendation -> RecommendationSheet(book.recommendation, dismiss) { recommendation ->
                failure(viewModel.setRecommendation(recommendation))
            }
            Sheet.Gift -> GiftSheet(book.gift, dismiss) { gift -> failure(viewModel.setGift(gift)) }
            Sheet.Cover -> {
                LaunchedEffect(Unit) { viewModel.loadCoverChoices() }
                CoverPickerSheet(book, viewModel.coverChoices, viewModel.coverChoicesFailed, dismiss) { choice ->
                    failure(viewModel.chooseCover(choice))
                }
            }
            is Sheet.Field -> FieldEditSheet(book, current.field, dismiss) { correction -> failure(viewModel.save(correction, book.rating)) }
            Sheet.Progress -> ReadingProgressSheet(book.currentPage, book.pageCount, dismiss) { page, status ->
                failure(viewModel.recordPage(page, status))
            }
            Sheet.Rating -> RatingPromptSheet(book.rating, dismiss, onRemove = {
                sheet = null
                run { viewModel.removeRating() }
            }) { stars ->
                sheet = null
                run { viewModel.rate(stars) }
            }
            null -> Unit
        }
        if (showRecommendToFriend) {
            RecommendToFriendSheet(
                book = book,
                friends = friends,
                alreadySent = recommendedTo,
                onSend = { ids ->
                    try {
                        val sent = client.recommend(book.id, ids)
                        recommendedTo = recommendedTo + ids
                        viewModel.hasRecommended = true
                        sent.isNotEmpty() || ids.isNotEmpty()
                    } catch (error: Throwable) {
                        if (error is kotlinx.coroutines.CancellationException) throw error
                        viewModel.fail(error)
                        showRecommendToFriend = false
                        false
                    }
                },
                onClose = { showRecommendToFriend = false },
            )
        }
    }
    val error = viewModel.errorMessage
    if (error != null && book != null && sheet == null) BoukinAlert(L("Enregistrement impossible"), error, onDismiss = viewModel::dismissError)
    viewModel.awaitFailed?.let { BoukinAlert(L("Impossible de suivre ce livre"), it, onDismiss = { viewModel.awaitFailed = null }) }
}

/**
 * The saga of the reader's book as a lacking volume's page reads it: the edition of their copy,
 * followed as the saga's screen opens one.
 */
private fun sagaHolding(book: Book, series: SeriesMembership, ownedCount: Int) = SagaDiscovery(
    series = FollowedSeries(
        seriesId = series.id,
        name = series.name,
        isAudio = book.format == BookFormat.AUDIOBOOK,
        author = book.authors.firstOrNull(),
        language = book.language,
        state = null,
        genre = book.genre,
        ownedCount = ownedCount,
        openedFormat = book.format,
    ),
    releases = SagaReleases(watched = true, next = null),
)

private const val NOTE_MAX_LENGTH = 10_000

private sealed interface Sheet {
    data object Edit : Sheet
    data object Genre : Sheet
    data object JoinSeries : Sheet
    data object Recommendation : Sheet
    data object Gift : Sheet
    data object Cover : Sheet
    data object Progress : Sheet
    data object Rating : Sheet
    data class Field(val field: BookField) : Sheet
}

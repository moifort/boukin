package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.news.components.pages.NarratedRecordingPage
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.polyforms.shiori.LocalAppRouter
import com.polyforms.shiori.LocalTabIsShown
import com.polyforms.shiori.features.authors.AuthorScreen
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.discover.AwardWinnerScreen
import com.polyforms.shiori.features.discover.SuggestionScreen
import com.polyforms.shiori.features.friends.FriendBookScreen
import com.polyforms.shiori.features.library.LibraryDestinationScreen
import com.polyforms.shiori.features.narrators.NarratorScreen
import com.polyforms.shiori.features.news.components.pages.NewsAction
import com.polyforms.shiori.features.news.components.pages.NewsPage
import com.polyforms.shiori.features.settings.NotificationSettingsScreen
import com.polyforms.shiori.shared.platform.ShioriSheet
import com.polyforms.shiori.shared.platform.Navigator
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ReloadsOnNotice
import com.polyforms.shiori.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/**
 * Runs `appears` each time the page comes in sight — its tab to the front, the page pushed over it
 * gone — and `leaves` when it goes out of it, as iOS's `.task` and `.onDisappear` on a tab kept
 * alive. On its own, so that showing and hiding the tab recomposes this and not the screen.
 */
@Composable
private fun OnEachVisit(appears: () -> Unit, leaves: () -> Unit) {
    val navigator = currentNavigator
    val isShown = LocalTabIsShown.current && navigator.depth == 0
    LaunchedEffect(isShown) { if (isShown) appears() else leaves() }
}

/**
 * The Actu tab, connected: owns the ViewModel, its loads, and what a tap opens. Draws `NewsPage`.
 *
 * What opens is what the app already has: a friend's book on its read-only page, an author's
 * page, a narrator's page, a release on the page its watch holds.
 */
@Composable
fun NewsScreen(client: NewsClient = NewsClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { NewsViewModel(client, scope) }
    val navigator = currentNavigator
    val router = LocalAppRouter.current
    var showsAlerts by remember { mutableStateOf(false) }
    // The recording's page acts through this screen's model: its card stays while it is open.
    var openedRecording by remember { mutableStateOf<String?>(null) }
    OnEachVisit(
        appears = {
            openedRecording = null
            // Not tied to the visit: a page opened before the answer still finds it on its way back.
            scope.launch { viewModel.loadOnAppear() }
        },
        // The books taken leave while out of sight.
        leaves = { viewModel.leaveTaken(openedRecording) },
    )
    ReloadsOnDataChange { viewModel.load() }
    ReloadsOnNotice(AwaitedApi.didChange) { viewModel.load() }
    // Laid out again only when what it is made of changes, not on each recomposition of the screen.
    val agenda by remember { derivedStateOf { viewModel.agenda() } }
    lateinit var handle: suspend (NewsAction) -> Unit
    handle = { action ->
        when (action) {
            is NewsAction.Open -> {
                openedRecording = action.card.key.takeIf { (action.card as? NewsCard.Released)?.item is ReleasedItem.Narrator }
                navigator.open(action.card, viewModel::setHidden) { card, news ->
                    // The recording itself, the card's own choices with it.
                    NarratedRecordingPage(card, news, card.key in viewModel.wished, viewModel.wished, handle)
                }
            }
            is NewsAction.Wish -> viewModel.wish(action.card, action.format)
            is NewsAction.Unwish -> viewModel.unwish(action.card)
            is NewsAction.Dismiss -> viewModel.dismiss(action.card)
            is NewsAction.Reconsider -> viewModel.reconsider(action.card)
            is NewsAction.Hide -> viewModel.setHidden(true, action.card)
            is NewsAction.Undo -> viewModel.undo(action.card, action.isWished)
            is NewsAction.Add -> viewModel.add(action.card, action.status, action.format, action.hidden)
            is NewsAction.AwaitEdition -> viewModel.awaitEdition(action.card, action.format)
            is NewsAction.OpenLibrary -> navigator.push { LibraryDestinationScreen(action.destination) }
            is NewsAction.OpenPerson -> when (val target = action.target) {
                is NewsPersonTarget.Friend -> router.showFriend(target.friendId)
                is NewsPersonTarget.Author -> navigator.push { AuthorScreen(target.author.key, target.author.name) }
                is NewsPersonTarget.Narrator -> navigator.push { NarratorScreen(target.narrator.key, target.narrator.name) }
            }
            is NewsAction.Heart -> viewModel.heart(action.person, action.isHearted)
            NewsAction.OpenAlerts -> showsAlerts = true
            NewsAction.Refresh -> viewModel.load()
        }
    }
    NewsPage(
        agenda,
        viewModel.wished,
        viewModel.missingFavorites,
        viewModel.hearted,
        viewModel.isLoading,
        viewModel.errorMessage,
        viewModel.alertsSilenced,
        handle,
    )
    if (showsAlerts) {
        val close = {
            showsAlerts = false
            scope.launch { viewModel.loadAlerts() }
            Unit
        }
        ShioriSheet(close) { dismiss -> NotificationSettingsScreen(onClose = dismiss) }
    }
}

/**
 * A card's book on the page the rest of the app opens it on: a friend's on its read-only page, a
 * release on the volume, edition or author it came from, a narrator's recording on its own page
 * ([recording]), a discovery or a prize on its own, which tells whether it was turned down there
 * ([setHidden]). A release looks itself up behind its loader.
 */
private fun Navigator.open(card: NewsCard, setHidden: (Boolean, NewsCard) -> Unit, recording: @Composable (NewsCard, NarratorNews) -> Unit) = push {
    when (card) {
        is NewsCard.Friend -> card.move.lead.let { FriendBookScreen(it.friendId, it.bookId, it.friendName, isRecommended = it.kind == FeedEventKind.RECOMMENDED) }
        is NewsCard.Released -> when (val item = card.item) {
            is ReleasedItem.Release -> UpcomingReleaseScreen(item.release)
            is ReleasedItem.Narrator -> recording(card, item.news)
        }
        is NewsCard.Upcoming -> UpcomingReleaseScreen(card.release)
        is NewsCard.Discovery -> if (card.suggestion.chartKey == null) SuggestionScreen(card.suggestion, onTurnedDown = { setHidden(it, card) })
                else card.suggestion.let { pick ->
                    val release = pick.release
                    com.polyforms.shiori.features.authors.AuthorWorkScreen(
                        com.polyforms.shiori.features.authors.AuthorWork(pick.title, release.firstPublishedIn, pick.coverURL,
                            release.language, release.series, pick.authors.firstOrNull(), pick.format),
                        com.polyforms.shiori.features.discover.ReleaseItem.AcclaimedBook(requireNotNull(pick.chartKey), pick.format),
                        pick.authors.firstOrNull().orEmpty(),
                    )
                }
        is NewsCard.Award -> AwardWinnerScreen(card.winner, onTurnedDown = { setHidden(it, card) })
    }
}


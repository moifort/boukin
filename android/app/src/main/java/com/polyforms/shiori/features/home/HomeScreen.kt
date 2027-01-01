package com.polyforms.shiori.features.home

import com.polyforms.shiori.features.home.components.organisms.HomeHeroItem
import com.polyforms.shiori.shared.DiscoveryTip
import com.polyforms.shiori.shared.DiscoveryTips
import com.polyforms.shiori.shared.LocalDiscoveryTips
import com.polyforms.shiori.shared.shell.DiscoveryTipHost
import com.polyforms.shiori.features.goodreads.GoodreadsImportMode
import com.polyforms.shiori.features.goodreads.GoodreadsImportScreen
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.shared.platform.FullScreenCover
import com.polyforms.shiori.features.friends.FriendBookScreen
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import com.polyforms.shiori.TabSelection
import com.polyforms.shiori.features.friends.FriendsClient
import com.polyforms.shiori.features.listening.ListeningButtonState
import com.polyforms.shiori.features.listening.LocalAudiblePlayer
import com.polyforms.shiori.features.listening.press
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import com.polyforms.shiori.LocalAppRouter
import com.polyforms.shiori.features.book.BookScreen
import com.polyforms.shiori.features.book.components.pages.ReadingProgressSheet
import com.polyforms.shiori.features.authors.AuthorScreen
import com.polyforms.shiori.features.narrators.NarratorScreen
import com.polyforms.shiori.features.discover.AnnouncedVolumeScreen
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.wishlist.WishScreen
import com.polyforms.shiori.features.wishlist.WishlistApi
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ReloadsOnNotice
import com.polyforms.shiori.features.discover.AwaitedEditionScreen
import com.polyforms.shiori.features.discover.SuggestionScreen
import com.polyforms.shiori.features.home.components.organisms.FinishedBookSheet
import com.polyforms.shiori.features.home.components.pages.HomeAction
import com.polyforms.shiori.features.home.components.pages.HomeHeader
import com.polyforms.shiori.features.home.components.pages.HomePage
import com.polyforms.shiori.features.import.AmazonImportSheet
import com.polyforms.shiori.features.import.BackgroundSync
import com.polyforms.shiori.features.import.ImportSource
import com.polyforms.shiori.features.onboarding.LocalAccount
import com.polyforms.shiori.features.series.SeriesScreen
import com.polyforms.shiori.shared.platform.AccountSettingsButton
import com.polyforms.shiori.shared.Book

import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import kotlinx.coroutines.launch

private sealed interface HomeSheet {
    data class Source(val source: ImportSource) : HomeSheet
    data class Finished(val book: Book) : HomeSheet
    data class Progress(val book: Book) : HomeSheet
}

/** The Home tab, connected: the dashboard and every page it opens. */
@Composable
fun HomeScreen(
    client: HomeClient = HomeClient.live,
    friendsClient: FriendsClient = FriendsClient.live,
    /** Whether an Audible title is kept on the phone, for its card's tag. */
    isDownloaded: (Book) -> Boolean = { false },
    widgetOwner: String? = null,
) {
    /** The Audible player, in a build that carries it. */
    val player = LocalAudiblePlayer.current
    val scope = rememberCoroutineScope()
    val viewModel = remember(widgetOwner) { HomeViewModel(client, scope, widgetOwner = widgetOwner) }
    val navigator = currentNavigator
    val router = LocalAppRouter.current
    val account = LocalAccount.current
    val tips = LocalDiscoveryTips.current ?: DiscoveryTips.shared
    var sheet by remember { mutableStateOf<HomeSheet?>(null) }
    // The Goodreads import, opened from an empty library's hero.
    var importingGoodreads by remember { mutableStateOf(false) }
    // Set by a release alert tapped: the hero turns to what it told.
    var heroFocus by remember { mutableStateOf<HeroFocus?>(null) }

    LaunchedEffect(Unit) {
        if (LibraryPreparation.isActive) {
            LibraryPreparation.loadHome = {
                viewModel.load()
                viewModel.errorMessage == null
            }
        }
        viewModel.loadOnAppear()
    }
    ReloadsOnDataChange { viewModel.load() }
    // A wish made or dropped from any tab comes into the rail, or leaves.
    ReloadsOnNotice(WishlistApi.didChange) { viewModel.reloadWishes() }
    // A recording awaited or given up comes into the releases, or leaves.
    ReloadsOnNotice(AwaitedApi.didChange) { viewModel.reloadReleases() }
    // Left for another tab or a page pushed over it: the discoveries taken and the releases seen
    // from the carousel leave the line while out of sight.
    // Derived, so the home hears of a tab change only when it is the one left or come back to:
    // read as it is, every switch between two other tabs recomposed this screen under them.
    val inSight by remember { derivedStateOf { router.selectedTab == TabSelection.HOME && navigator.depth == 0 } }
    LaunchedEffect(inSight) { if (!inSight) viewModel.releaseTaken() }
    val context = LocalContext.current

    /** The hero's "Inviter": the link straight into the share sheet, as the Amis tab sends it. */
    fun invite() = scope.launch {
        try {
            val invitation = friendsClient.invite()
            com.polyforms.shiori.features.friends.InvitationShare.present(context, invitation)
        } catch (error: Exception) {
            if (!isCancellation(error)) viewModel.actionError = reportError(error)
        }
    }

    fun handle(action: HomeAction) {
        when (action) {
            is HomeAction.ShowLibrary -> router.openLibrary(action.request)
            is HomeAction.ShowSeries -> router.openSeries(action.request)
            is HomeAction.OpenSeries -> navigator.push { SeriesScreen(action.id, opening = action.opening) }
            is HomeAction.OpenBook -> navigator.push { BookScreen(action.book.id, card = action.book) }
            is HomeAction.OpenWish -> navigator.push { WishScreen(action.wish) }
            // The author of an edition awaited, or of a recording a narrator read, may have no book in the library.
            is HomeAction.OpenAuthor -> navigator.push { AuthorScreen(action.author.key, action.author.name, isOffered = true) }
            is HomeAction.OpenNarrator -> navigator.push { NarratorScreen(action.narrator.key, action.narrator.name) }
            HomeAction.ShowNews -> router.selectedTab = TabSelection.NEWS
            HomeAction.ShowStatistics -> {
                // Found: its bubble has nothing left to show.
                if (tips.isWanted(DiscoveryTip.STATISTICS)) tips.understand(DiscoveryTip.STATISTICS)
                navigator.push {
                    HomeStatisticsScreen(viewModel.dashboard, { router.openLibrary(it) }, viewModel.statistics)
                }
            }
            is HomeAction.FinishBook -> sheet = HomeSheet.Finished(action.book)
            is HomeAction.RecordProgress -> sheet = HomeSheet.Progress(action.book)
            is HomeAction.RateLastFinished -> scope.launch { viewModel.rate(action.book, action.stars) }
            HomeAction.Scan -> router.showAddSheet = true
            HomeAction.ScanShelf -> router.opensShelf = true
            is HomeAction.ConnectSource -> sheet = HomeSheet.Source(action.source)
            HomeAction.ImportGoodreads -> importingGoodreads = true
            is HomeAction.Listen -> player?.press(action.state, action.book)
            is HomeAction.OpenRelease -> when (val release = action.release) {
                is HomeRelease.Volume -> navigator.push { AnnouncedVolumeScreen(release.release.saga, release.release.volume) }
                is HomeRelease.Awaited -> navigator.push {
                    AwaitedEditionScreen(release.edition) { scope.launch { viewModel.stopAwaiting(release.edition) } }
                }
                // A favourite author's news, opened as Actualités opens it.
                is HomeRelease.Announced -> navigator.push { com.polyforms.shiori.features.news.UpcomingReleaseScreen(release.release) }
            }
            is HomeAction.OpenDiscovery -> navigator.push {
                val choices = viewModel.discoveryChoices
                DisposableEffect(Unit) {
                    onDispose {
                        // Turned down or taken on its page: gone from the hero before it shows.
                        val suggestion = action.suggestion
                        if (choices.isTurnedDown(suggestion) || choices.isTakenHere(suggestion)) viewModel.hideFromHero(HomeHeroItem.Discovery(suggestion))
                        if (suggestion.chartKey == null) scope.launch { viewModel.loadDiscoveries() }
                    }
                }
                if (action.suggestion.chartKey == null) SuggestionScreen(action.suggestion, choices, viewModel::choose)
                else action.suggestion.let { pick ->
                    com.polyforms.shiori.features.authors.AuthorWorkScreen(
                        pick.work,
                        com.polyforms.shiori.features.discover.ReleaseItem.AcclaimedBook(requireNotNull(pick.chartKey), pick.format),
                        pick.authors.firstOrNull().orEmpty(), onChanged = { scope.launch { viewModel.loadPopular() } },
                    )
                }
            }
            is HomeAction.SeeRelease -> viewModel.see(action.release)
            is HomeAction.UnseeRelease -> viewModel.unsee(action.release)
            is HomeAction.OpenPrompt -> when (action.prompt) {
                HomePrompt.AUDIBLE -> sheet = HomeSheet.Source(ImportSource.AUDIBLE)
                HomePrompt.KINDLE -> sheet = HomeSheet.Source(ImportSource.KINDLE)
                HomePrompt.FRIENDS -> invite()
            }
            is HomeAction.OpenRecommendation -> action.recommendation.let { recommendation ->
                navigator.push {
                    FriendBookScreen(
                        recommendation.friendId,
                        recommendation.bookId,
                        recommendation.friendName,
                        onAdded = { scope.launch { viewModel.load() } },
                        isRecommended = true,
                    )
                    // Added or wished from the friend's page: the hero lets it go.
                    DisposableEffect(Unit) { onDispose { scope.launch { viewModel.load() } } }
                }
            }
            is HomeAction.HideFromHero -> viewModel.hideFromHero(action.item)
        }
    }

    val route = router.homeRoute
    LaunchedEffect(route) {
        if (route == null) return@LaunchedEffect
        sheet = null
        val tellsRelease = route.destination == "release" && route.item == null
        if (viewModel.dashboard == null) {
            viewModel.awaitOpening()
        } else if (tellsRelease) {
            // What the alert told may have come out since the releases on screen were read.
            viewModel.reloadReleases()
        }
        // A release alert tapped: the page back at its top, the hero on the release it told.
        if (tellsRelease) heroFocus = HeroFocus(route.alert)
        val dashboard = viewModel.dashboard
        val action = when (route.destination) {
            "statistics" -> HomeAction.ShowStatistics
            "book", "audio", "progress" -> (dashboard?.reading.orEmpty() + dashboard?.toRead.orEmpty())
                .firstOrNull { it.id == route.item }?.let {
                    if (route.destination == "progress" && it.tracksPages) HomeAction.RecordProgress(it) else HomeAction.OpenBook(it)
                }
            "release" -> viewModel.releases.firstOrNull { it.id == route.item }?.let { HomeAction.OpenRelease(it) }
            "discovery" -> viewModel.discoveries?.suggestions?.firstOrNull { it.id == route.item }?.let { HomeAction.OpenDiscovery(it) }
            else -> null
        }
        if (router.homeRoute === route) {
            router.homeRoute = null
            if (action != null) handle(action)
        }
    }

    // Over a hero the bar shows its title and its avatar at the top alone: nothing to clear.
    DiscoveryTipHost(listOf(DiscoveryTip.STATISTICS), Modifier.background(Shiori.colors.groupedBackground)) {
        val dashboard = viewModel.dashboard
        val error = viewModel.errorMessage
        when {
            dashboard != null -> HomePage(
                dashboard,
                viewModel.releases,
                viewModel.hiddenReleases,
                viewModel.discoveries,
                viewModel.isSearchingDiscoveries,
                viewModel.discoveryChoices,
                viewModel::choose,
                popular = viewModel.popular,
                prompt = viewModel.shownPrompt,
                listeningState = { ListeningButtonState.of(it, player) },
                isDownloaded = isDownloaded,
                recommendations = viewModel.recommendations,
                onTakeRecommendation = viewModel::take,
                onTakeRelease = viewModel::take,
                onDismissRecommendation = viewModel::dismiss,
                onDismissPrompt = viewModel::dismiss,
                wishlist = Wishlist(viewModel.wishes.wishes, viewModel.awaited),
                heroFocus = heroFocus,
                onRefresh = viewModel::load,
                header = {
                    // The settings come up as a sheet, as from every other tab's avatar.
                    HomeHeader(avatar = {
                        AccountSettingsButton()
                    })
                },
            ) { action -> handle(action) }
            error != null -> Box(Modifier.fillMaxSize().statusBarsPadding(), contentAlignment = Alignment.Center) {
                FailureState(L("Accueil indisponible"), error) { viewModel.load() }
            }
            else -> CircularProgressIndicator(Modifier.align(Alignment.Center))
        }
    }

    when (val shown = sheet) {
        is HomeSheet.Source -> AmazonImportSheet(shown.source) {
            sheet = null
            // A connection alone sends no data change, but takes its prompt off the hero.
            scope.launch { viewModel.load() }
        }
        is HomeSheet.Finished -> FinishedBookSheet(shown.book, onDone = { stars, friendIds ->
            sheet = null
            scope.launch {
                viewModel.finish(shown.book)
                if (stars != null) viewModel.rate(shown.book, stars)
                if (friendIds.isNotEmpty()) viewModel.recommend(shown.book, friendIds)
            }
        }, onCancel = { sheet = null }, loadFriends = { client.friends() })
        is HomeSheet.Progress -> ReadingProgressSheet(shown.book.currentPage, shown.book.pageCount, { sheet = null }) { page, status ->
            viewModel.recordPage(shown.book, page, status)
        }
        null -> Unit
    }
    if (importingGoodreads) {
        FullScreenCover(onDismiss = { importingGoodreads = false }) {
            GoodreadsImportScreen(GoodreadsImportMode.SETTINGS) {
                importingGoodreads = false
                scope.launch { viewModel.load() }
            }
        }
    }
    val audible = BackgroundSync.audible
    val kindle = BackgroundSync.kindle
    val syncError = audible.errorMessage ?: kindle.errorMessage
    if (syncError != null) {
        ShioriAlert(
            if (audible.errorMessage != null) L("Import Audible interrompu") else L("Import Kindle interrompu"),
            L("%@ Vous pouvez relancer la synchronisation depuis les réglages.", syncError),
            onDismiss = { if (audible.errorMessage != null) audible.errorMessage = null else kindle.errorMessage = null },
        )
    }
    viewModel.actionError?.let { ShioriAlert(L("Action impossible"), it, onDismiss = { viewModel.actionError = null }) }
}


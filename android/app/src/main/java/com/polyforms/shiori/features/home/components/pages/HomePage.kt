package com.polyforms.shiori.features.home.components.pages

import com.polyforms.shiori.features.home.selectionGoal
import com.polyforms.shiori.shared.DiscoveryTip
import com.polyforms.shiori.shared.discoveryTipTarget
import com.polyforms.shiori.features.series.SeriesOpening
import com.polyforms.shiori.features.home.components.organisms.RecommendationTake
import com.polyforms.shiori.features.friends.ReceivedRecommendation
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.cover
import com.polyforms.shiori.features.wishlist.homeFoot
import com.polyforms.shiori.features.wishlist.isUnavailable
import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.shared.platform.pageEndRoom

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.testTag
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoice
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.home.HeroFocus
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.home.Dashboard
import com.polyforms.shiori.features.home.HomeRelease
import com.polyforms.shiori.features.home.HomePrompt
import com.polyforms.shiori.features.home.components.organisms.BACKDROP_RISE
import com.polyforms.shiori.features.listening.ListeningButtonState
import com.polyforms.shiori.features.narrators.NarratorDestination
import com.polyforms.shiori.shared.book.BookPerson
import com.polyforms.shiori.shared.book.CoverBackdrop
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.requiredHeight
import com.polyforms.shiori.features.home.components.organisms.HomeEmptyHero
import com.polyforms.shiori.features.home.components.organisms.HomeEmptyWall
import com.polyforms.shiori.features.home.components.organisms.HomeFiguresLine
import com.polyforms.shiori.features.home.components.organisms.HomeHeroCarousel
import com.polyforms.shiori.features.home.components.organisms.HomeHeroItem
import com.polyforms.shiori.features.home.components.organisms.HomeSearchingHero
import com.polyforms.shiori.features.home.components.organisms.PosterRow
import com.polyforms.shiori.features.home.components.organisms.PosterRowItem
import com.polyforms.shiori.features.home.components.organisms.ReadingFeatureCard
import com.polyforms.shiori.features.home.daysAgo
import com.polyforms.shiori.features.home.doneMonth
import com.polyforms.shiori.features.home.leadCoverURL
import com.polyforms.shiori.features.home.needsRatingsMonth
import com.polyforms.shiori.features.home.releaseTile
import com.polyforms.shiori.features.home.shownOnHome
import com.polyforms.shiori.features.import.ImportSource
import com.polyforms.shiori.features.library.LibraryFilter
import com.polyforms.shiori.features.library.LibraryRequest
import com.polyforms.shiori.features.series.SeriesRequest
import com.polyforms.shiori.features.series.components.organisms.SeriesCardRail
import com.polyforms.shiori.features.series.components.organisms.SeriesRailCard
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.SeriesState
import com.polyforms.shiori.shared.components.molecules.RowHeader
import com.polyforms.shiori.shared.components.molecules.RowHeaderStyle
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import kotlinx.coroutines.launch
import java.time.Instant
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

sealed interface HomeAction {
    data class ShowLibrary(val request: LibraryRequest) : HomeAction
    data class ShowSeries(val request: SeriesRequest) : HomeAction
    data class OpenSeries(val id: String, val opening: SeriesOpening? = null) : HomeAction
    data class OpenBook(val book: Book) : HomeAction
    /** A cover of "Liste d'envies": the wish's page. */
    data class OpenWish(val wish: Wish) : HomeAction
    data object ShowStatistics : HomeAction
    /** The Découvrir tab, from « Prochaines sorties ». */
    data object ShowNews : HomeAction
    data class FinishBook(val book: Book) : HomeAction
    data class RecordProgress(val book: Book) : HomeAction
    /** Stars given to the last book finished, from the hero's rating page. */
    data class RateLastFinished(val book: Book, val stars: Double) : HomeAction
    /** The play button of an Audible audiobook's card, in the state it showed. */
    data class Listen(val book: Book, val state: ListeningButtonState) : HomeAction
    data object Scan : HomeAction

    /** A whole shelf in one photo, from an empty library's first page or the hero's count of the books missing. */
    data object ScanShelf : HomeAction
    data class ConnectSource(val source: ImportSource) : HomeAction
    /** An empty library's Goodreads import. */
    data object ImportGoodreads : HomeAction
    data class OpenRelease(val release: HomeRelease) : HomeAction
    /** A hero page's author line: the author's page. */
    data class OpenAuthor(val author: AuthorDestination) : HomeAction
    /** A recording's « Lu par » line: the narrator's page. */
    data class OpenNarrator(val narrator: NarratorDestination) : HomeAction
    data class OpenDiscovery(val suggestion: Suggestion) : HomeAction
    data class SeeRelease(val release: HomeRelease) : HomeAction
    data class UnseeRelease(val release: HomeRelease) : HomeAction
    /** A hero prompt's button: the connection or the invitation. */
    data class OpenPrompt(val prompt: HomePrompt) : HomeAction
    /** A friend's recommendation, opened from the hero. */
    data class OpenRecommendation(val recommendation: ReceivedRecommendation) : HomeAction
    /** A hero page turned down, or its book taken, and not taken back in time. */
    data class HideFromHero(val item: HomeHeroItem) : HomeAction
}

object HomeCaptions {
    fun opened(book: Book): String {
        val startedAt = book.startedAt ?: return book.authorLine
        val days = startedAt.daysAgo()
        return if (days == 0) L("commencé aujourd'hui") else L("depuis %lldj", days)
    }

    fun shelved(book: Book): String {
        val addedAt = book.addedAt ?: return book.authorLine
        val days = addedAt.daysAgo()
        return when {
            days < 1 -> L("Aujourd'hui")
            days == 1 -> L("Hier")
            days < 30 -> L("%lld jours", days)
            days < 60 -> L("1 mois")
            days < 365 -> L("%lld mois", days / 30)
            days < 730 -> L("1 an")
            else -> L("%lld ans", days / 365)
        }
    }
}

fun homeHeroItems(
    releases: List<HomeRelease>,
    seen: Set<String>,
    discoveries: MonthlyDiscoveries?,
    prompt: HomePrompt? = null,
    recommendations: List<ReceivedRecommendation> = emptyList(),
    told: HeroFocus? = null,
    popular: List<Suggestion> = emptyList(),
): List<HomeHeroItem> = HomeHeroItem.items(
    releases,
    discoveries?.shownOnHome ?: emptyList(),
    discoveries?.needsRatingsMonth,
    seen,
    prompt,
    recommendations = recommendations,
    told = told,
    popular = popular,
    selectionGoal = discoveries?.selectionGoal,
)

/**
 * Whether the Home opens on a hero that runs up under the bar: the carousel, the empty shelf's
 * prompt before the first book, the wait on the month's selection, or the bare backdrop once the
 * month's discoveries are all answered.
 */
fun opensOnHero(
    dashboard: Dashboard?,
    releases: List<HomeRelease>,
    seen: Set<String>,
    discoveries: MonthlyDiscoveries?,
    isSearching: Boolean,
    prompt: HomePrompt? = null,
    recommendations: List<ReceivedRecommendation> = emptyList(),
    told: HeroFocus? = null,
    popular: List<Suggestion> = emptyList(),
): Boolean {
    dashboard ?: return false
    if (dashboard.libraryIsEmpty) return true
    return homeHeroItems(releases, seen, discoveries, prompt, recommendations, told, popular).isNotEmpty() || isSearching || discoveries?.doneMonth() != null
}

/** How far down the bare backdrop reaches: the head and the figures. */
private val bareBackdropHeight = 250.dp
/** How tall its fade into the page is, down to the first row. */
private val bareFadeHeight = 110.dp

/** The Home on a phone: the hero, the figures, then the reading, the pile, the releases, the sagas. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomePage(
    dashboard: Dashboard,
    releases: List<HomeRelease>,
    seenReleases: Set<String>,
    discoveries: MonthlyDiscoveries?,
    isSearchingDiscoveries: Boolean,
    discoveryChoices: DiscoveryChoices,
    onDiscoveryChoice: suspend (Suggestion, DiscoveryChoice) -> Boolean,
    onRefresh: suspend () -> Unit,
    header: @Composable (onHero: Boolean) -> Unit,
    /** The popular books of the reader's genres, after the discoveries. */
    popular: List<Suggestion> = emptyList(),
    /** The one thing the hero asks the reader to set up, after its pages. */
    prompt: HomePrompt? = null,
    /** The play button of each audiobook open, once the Audible player is built; null for a book that plays nothing. */
    listeningState: (Book) -> ListeningButtonState? = { null },
    /** Whether an Audible title is kept on the phone, for its card's tag. */
    isDownloaded: (Book) -> Boolean = { false },
    /** The books friends recommended that lead the hero. */
    recommendations: List<ReceivedRecommendation> = emptyList(),
    /** A choice from a friend's recommendation's "+ Ajouter", or null when it is taken back. Answers whether the server took it. */
    onTakeRecommendation: suspend (ReceivedRecommendation, RecommendationTake?) -> Boolean = { _, _ -> true },
    /** A choice from a release's "+ Ajouter", or null when its capsule takes it back. Answers whether the server took it. */
    onTakeRelease: suspend (HomeRelease, RecommendationTake?) -> Boolean = { _, _ -> true },
    /** A recommendation turned down from the hero's eye, or taken back. Answers whether the server took it. */
    onDismissRecommendation: suspend (ReceivedRecommendation, Boolean) -> Boolean = { _, _ -> true },
    /** A hero prompt turned down, or taken back. Answers whether the server took it. */
    onDismissPrompt: suspend (HomePrompt, Boolean) -> Boolean = { _, _ -> true },
    /** The wishlist under the pile: its latest wishes and the editions awaited, of which the rail shows the last added. */
    wishlist: Wishlist = Wishlist(),
    /** Changed when a release alert is tapped: the page goes back to its top and the hero turns to the release it told. */
    heroFocus: HeroFocus? = null,
    onAction: (HomeAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()
    LaunchedEffect(heroFocus) { if (heroFocus != null) scroll.animateScrollTo(0) }
    val items = homeHeroItems(releases, seenReleases, discoveries, prompt, recommendations, heroFocus, popular)
    val onHero = opensOnHero(dashboard, releases, seenReleases, discoveries, isSearchingDiscoveries, prompt, recommendations, heroFocus, popular)
    // The month's discoveries all answered and nothing else to put forward: no hero, the bar's
    // title and the figures over the colours of the book read now, melting into the rows.
    val onBareBackdrop = onHero && items.isEmpty() && !dashboard.libraryIsEmpty && !isSearchingDiscoveries && discoveries?.doneMonth() != null
    val month = discoveries?.month ?: MonthlyDiscoveries.month(Instant.now())
    var refreshing by remember { mutableStateOf(false) }

    @Composable
    fun Figures(modifier: Modifier) {
        HomeFiguresLine(
            dashboard.currentYear,
            dashboard.readThisYear,
            dashboard.favoriteCount,
            dashboard.toReadCount,
            dashboard.pagesThisYear,
            dashboard.hoursThisYear,
            showsPagesAtZero = dashboard.libraryIsEmpty,
            // Before the first book read, the statistics have nothing to show.
            modifier = modifier.discoveryTipTarget(if (dashboard.readCount > 0) listOf(DiscoveryTip.STATISTICS) else emptyList()),
        ) { onAction(HomeAction.ShowStatistics) }
    }

    PullToRefreshBox(refreshing, onRefresh = {
        refreshing = true
        scope.launch {
            onRefresh()
            refreshing = false
        }
    }, Modifier.fillMaxSize()) {
        // Put while the page scrolls over it.
        if (dashboard.libraryIsEmpty && items.isEmpty()) HomeEmptyWall()
        Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(bottom = pageEndRoom())) {
            if (onBareBackdrop) {
                Box {
                    // Up under the bar and the status bar, as a hero's, and taking no room: the
                    // rows follow the figures.
                    Box(Modifier.matchParentSize()) {
                        CoverBackdrop(
                            dashboard.leadCoverURL,
                            Modifier.fillMaxWidth().wrapContentHeight(Alignment.Top, unbounded = true)
                                .requiredHeight(bareBackdropHeight + BACKDROP_RISE).offset(y = -BACKDROP_RISE),
                            fadeHeight = bareFadeHeight,
                        )
                    }
                    ShioriTheme(dark = Shiori.colors.isDark) {
                        Column(Modifier.statusBarsPadding()) {
                            header(true)
                            Figures(Modifier.padding(start = 24.dp, end = 24.dp, top = 6.dp, bottom = 12.dp))
                        }
                    }
                }
            } else if (onHero) {
                ShioriTheme(dark = Shiori.colors.isDark) {
                    Column(Modifier.zIndex(1f).statusBarsPadding()) {
                        header(true)
                        // The figures head the page, over the hero's colours. Not before the first
                        // book: four zeros greet no one.
                        if (!dashboard.libraryIsEmpty) Figures(Modifier.padding(start = 24.dp, end = 24.dp, top = 6.dp, bottom = 12.dp))
                    }
                }
                when {
                    items.isNotEmpty() -> HomeHeroCarousel(
                        items,
                        onOpenRelease = { onAction(HomeAction.OpenRelease(it)) },
                        onOpen = { onAction(HomeAction.OpenDiscovery(it)) },
                        onChoice = onDiscoveryChoice,
                        choices = discoveryChoices,
                        onHidden = { onAction(HomeAction.HideFromHero(it)) },
                        onSeeRelease = { onAction(HomeAction.SeeRelease(it)) },
                        onUnseeRelease = { onAction(HomeAction.UnseeRelease(it)) },
                        onRate = { onAction(HomeAction.ShowLibrary(LibraryRequest(filter = LibraryFilter.Status(ReadingStatus.READ)))) },
                        onScanShelf = { onAction(HomeAction.ScanShelf) },
                        lastFinished = dashboard.lastFinished,
                        onRateBook = { book, stars -> onAction(HomeAction.RateLastFinished(book, stars)) },
                        onPrompt = { onAction(HomeAction.OpenPrompt(it)) },
                        onDismissPrompt = onDismissPrompt,
                        onOpenRecommendation = { onAction(HomeAction.OpenRecommendation(it)) },
                        onTakeRecommendation = onTakeRecommendation,
                        onTakeRelease = onTakeRelease,
                        onDismissRecommendation = onDismissRecommendation,
                        onOpenPerson = { person ->
                            onAction(
                                when (person) {
                                    is BookPerson.Author -> HomeAction.OpenAuthor(AuthorDestination(person.person.key, person.person.name))
                                    is BookPerson.Narrator -> HomeAction.OpenNarrator(NarratorDestination(person.person.key, person.person.name))
                                },
                            )
                        },
                        backdropCover = dashboard.leadCoverURL,
                        discoveryMonth = month,
                        focus = heroFocus,
                    )
                    dashboard.libraryIsEmpty -> HomeEmptyHero(
                        onScan = { onAction(HomeAction.Scan) },
                        onScanShelf = { onAction(HomeAction.ScanShelf) },
                        onConnect = { onAction(HomeAction.ConnectSource(it)) },
                        onGoodreads = { onAction(HomeAction.ImportGoodreads) },
                    )
                    else -> HomeSearchingHero(month, dashboard.readCount + dashboard.reading.size + dashboard.toReadCount, dashboard.leadCoverURL)
                }
            } else {
                Box(Modifier.statusBarsPadding()) { header(false) }
            }
            Column(Modifier.padding(top = if (onHero) 16.dp else 14.dp), verticalArrangement = Arrangement.spacedBy(30.dp)) {
                // A phone's hero holds the scan and the imports.
                if (!dashboard.libraryIsEmpty && !onHero) {
                    Figures(Modifier.padding(horizontal = 20.dp))
                }
                ReadingRow(dashboard, listeningState, isDownloaded, onAction)
                if (dashboard.toRead.isNotEmpty()) {
                    Section(L("Pile à lire"), onTitle = { onAction(HomeAction.ShowLibrary(LibraryRequest(filter = LibraryFilter.Status(ReadingStatus.TO_READ)))) }) {
                        PosterRow(dashboard.toRead.map { PosterRowItem(it, HomeCaptions.shelved(it)) }) { onAction(HomeAction.OpenBook(it)) }
                    }
                }
                // The wishlist's last added, as its own "Récemment ajoutés": wishes and editions awaited
                // together, out or not, the latest first, each under where it came from — the friend, the
                // award, "Découverte" — or an edition announced under its day.
                val wished = wishlist.recentlyAdded
                if (wished.isNotEmpty()) {
                    Section(L("Liste d'envies"), onTitle = { onAction(HomeAction.ShowLibrary(LibraryRequest(opensWishlist = true))) }) {
                        PosterRow(
                            wished.map { wishItem(it, onAction) },
                            Modifier.testTag("home-wishes"),
                        ) {}
                    }
                }
                if (releases.isNotEmpty() && !dashboard.libraryIsEmpty) {
                    Section(L("Prochaines sorties"), onTitle = { onAction(HomeAction.ShowNews) }) {
                        PosterRow(
                            releases.map { release ->
                                PosterRowItem(releaseTile(release), release.posterLabel) { onAction(HomeAction.OpenRelease(release)) }
                            },
                        ) {}
                    }
                }
                if (dashboard.series.isNotEmpty()) {
                    Section(L("Séries en cours"), onTitle = { onAction(HomeAction.ShowSeries(SeriesRequest(state = SeriesState.IN_PROGRESS))) }) {
                        SeriesCardRail(dashboard.series.map { series -> SeriesRailCard(series, releaseTag(series.id, releases)) { onAction(HomeAction.OpenSeries(series.id, SeriesOpening.of(series))) } })
                    }
                }
            }
        }
    }
}

@Composable
private fun Section(title: String, onTitle: (() -> Unit)? = null, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RowHeader(title, Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE, action = onTitle)
        content()
    }
}

@Composable
private fun ReadingRow(dashboard: Dashboard, listeningState: (Book) -> ListeningButtonState?, isDownloaded: (Book) -> Boolean, onAction: (HomeAction) -> Unit) {
    if (dashboard.reading.isEmpty()) return
    Section(L("En cours"), onTitle = { onAction(HomeAction.ShowLibrary(LibraryRequest(filter = LibraryFilter.Status(ReadingStatus.READING)))) }) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val width = maxWidth - 40.dp
            val cardWidth = if (dashboard.reading.size > 1) width - 32.dp else width
            LazyRow(contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                items(dashboard.reading, key = { it.id }) { book ->
                    ReadingFeatureCard(
                        book,
                        HomeCaptions.opened(book),
                        Modifier.width(cardWidth),
                        onOpen = { onAction(HomeAction.OpenBook(book)) },
                        onFinish = { onAction(HomeAction.FinishBook(book)) },
                        onProgress = { onAction(HomeAction.RecordProgress(book)) },
                        onOpenSeries = book.series?.let { series -> { onAction(HomeAction.OpenSeries(series.id, SeriesOpening.of(book))) } },
                        listening = listeningState(book),
                        onListen = { listeningState(book)?.let { onAction(HomeAction.Listen(book, it)) } },
                        isDownloaded = isDownloaded(book),
                    )
                }
            }
        }
    }
}

private fun releaseTag(seriesId: String, releases: List<HomeRelease>): String? {
    for (release in releases) {
        if (release !is HomeRelease.Volume || release.release.saga.series.seriesId != seriesId) continue
        val volume = release.release.volume
        val date = volume.date
        if (date == null || !ReleaseDateText.isUpcoming(date)) return L("Tome %lld disponible", volume.number)
        return L("Tome %lld · %@", volume.number, ReleaseDateText.short(date))
    }
    return null
}

/** The Home's bar: its title, then the account's face. */
@Composable
fun HomeHeader(avatar: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(L("Accueil"), style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = Shiori.colors.label)
        Spacer(Modifier.weight(1f))
        avatar()
    }
}

/** One not to be had yet is greyed, and TalkBack says so. */
private fun wishItem(entry: WishlistEntry, onAction: (HomeAction) -> Unit) = PosterRowItem(
    entry.cover,
    if (entry.isUnavailable) {
        PosterLabel(entry.homeFoot, dimming = PosterLabel.SET_ASIDE_DIMMING, isGreyed = true, spokenState = L("Indisponible"))
    } else {
        PosterLabel(entry.homeFoot)
    },
) {
    onAction(
        when (entry) {
            is WishlistEntry.OfWish -> HomeAction.OpenWish(entry.wish)
            is WishlistEntry.OfEdition -> HomeAction.OpenRelease(HomeRelease.Awaited(entry.edition))
        },
    )
}

@Preview(showBackground = true)
@Composable
private fun HomePageMonthDonePreview() = PreviewSurface {
    HomePage(
        DebugFixtures.dashboard,
        releases = emptyList(),
        seenReleases = emptySet(),
        discoveries = MonthlyDiscoveries(MonthlyDiscoveries.month(Instant.now()), MonthlyDiscoveries.Status.READY, emptyList()),
        isSearchingDiscoveries = false,
        discoveryChoices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
        onDiscoveryChoice = { _, _ -> true },
        onRefresh = {},
        header = { HomeHeader(avatar = {}) },
    ) {}
}

@Preview(showBackground = true)
@Composable
private fun HomePageFewBooksPreview() = PreviewSurface {
    HomePage(
        DebugFixtures.dashboard,
        releases = emptyList(),
        seenReleases = emptySet(),
        discoveries = MonthlyDiscoveries(MonthlyDiscoveries.month(Instant.now()), MonthlyDiscoveries.Status.NONE, emptyList(), booksNeeded = 3, booksRequired = 10),
        isSearchingDiscoveries = false,
        discoveryChoices = remember { DiscoveryChoices() },
        onDiscoveryChoice = { _, _ -> true },
        onRefresh = {},
        header = { HomeHeader(avatar = {}) },
    ) {}
}

@Preview(showBackground = true)
@Composable
private fun HomePagePreview() = PreviewSurface {
    HomePage(
        DebugFixtures.dashboard,
        releases = emptyList(),
        seenReleases = emptySet(),
        discoveries = DebugFixtures.discoveries,
        isSearchingDiscoveries = false,
        discoveryChoices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
        onDiscoveryChoice = { _, _ -> true },
        onRefresh = {},
        header = { HomeHeader(avatar = {}) },
        wishlist = com.polyforms.shiori.features.wishlist.WishlistFixtures.wishlist,
    ) {}
}

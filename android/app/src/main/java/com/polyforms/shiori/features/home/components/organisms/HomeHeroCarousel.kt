package com.polyforms.shiori.features.home.components.organisms

import com.polyforms.shiori.shared.components.organisms.HiddenTick
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.key
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.draw.scale
import com.polyforms.shiori.features.home.HeroTakes
import com.polyforms.shiori.features.home.SelectionGoal
import com.polyforms.shiori.features.news.components.pages.popularTitle
import com.polyforms.shiori.shared.components.atoms.WishlistLine
import com.polyforms.shiori.shared.components.molecules.AddMenuLeaving
import com.polyforms.shiori.shared.components.molecules.Hiding
import com.polyforms.shiori.shared.components.molecules.PageDots
import com.polyforms.shiori.shared.components.styles.reduceMotion
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.first
import com.polyforms.shiori.features.home.awaitedState
import com.polyforms.shiori.features.home.draft
import com.polyforms.shiori.features.home.takenFormats
import com.polyforms.shiori.shared.components.styles.FitsOrElse
import com.polyforms.shiori.shared.components.styles.pageInk
import com.polyforms.shiori.shared.components.styles.heroInk
import java.time.Instant
import com.polyforms.shiori.shared.components.styles.ActionFill
import com.polyforms.shiori.shared.book.PosterLabel
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import com.polyforms.shiori.features.friends.ReceivedRecommendation
import androidx.compose.ui.graphics.graphicsLayer
import com.polyforms.shiori.shared.components.molecules.AddMenuButton
import com.polyforms.shiori.shared.components.molecules.AddMenuSize
import com.polyforms.shiori.shared.components.molecules.NotInterestedToggle
import com.polyforms.shiori.shared.components.molecules.TakenState
import com.polyforms.shiori.features.friends.components.organisms.bookAddMenu
import com.polyforms.shiori.features.friends.takenAs
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.onClick
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlinx.coroutines.launch
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.discover.components.molecules.SuggestionWhyLine
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryAddLook
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryButtons
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoice
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices
import com.polyforms.shiori.features.home.HomePrompt
import com.polyforms.shiori.R
import com.polyforms.shiori.shared.components.molecules.ActionToggle
import com.polyforms.shiori.shared.components.styles.ActionButton
import com.polyforms.shiori.shared.components.styles.ActionLabel
import com.polyforms.shiori.shared.components.styles.ActionSize
import com.polyforms.shiori.shared.components.styles.IconGesture
import com.polyforms.shiori.shared.components.styles.saturation
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.ui.res.painterResource
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.home.HeroFocus
import com.polyforms.shiori.features.home.HomeRelease
import com.polyforms.shiori.features.home.releaseTile
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.book.CoverBackdrop
import com.polyforms.shiori.shared.components.atoms.CoverTags
import com.polyforms.shiori.shared.components.atoms.OutlinedTag
import com.polyforms.shiori.shared.components.atoms.coverTagsAreEmpty
import com.polyforms.shiori.shared.components.molecules.LocalCommunityRating
import com.polyforms.shiori.shared.components.molecules.ReleaseDateBadge
import com.polyforms.shiori.shared.components.organisms.BookCover
import com.polyforms.shiori.shared.components.styles.Motion
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable
import java.time.LocalDate
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.time.temporal.WeekFields
import java.util.Locale
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

/**
 * What the reader takes of a friend's recommendation from the hero's "+ Ajouter": onto the pile or
 * among the books read, in a format; onto the wish list; its edition in the app's language awaited.
 */
sealed interface RecommendationTake {
    /** [hidden]: « Ne pas partager » was ticked. */
    data class Add(val status: CopiedStatus, val format: BookFormat, val hidden: Boolean) : RecommendationTake
    /** Onto the wish list, in the format chosen. */
    data class Wish(val format: ReleaseFormat) : RecommendationTake
    data class AwaitEdition(val format: ReleaseFormat) : RecommendationTake

    /** What the button says once it went through. */
    val taken: TakenState
        get() = when (this) {
            is Add -> if (status == CopiedStatus.READ) TakenState.Read(format == BookFormat.AUDIOBOOK) else TakenState.ToRead(format == BookFormat.AUDIOBOOK)
            is Wish -> TakenState.Wished
            is AwaitEdition -> TakenState.Awaited(format)
        }
}

/** The book whose readers' rating a page looks up: a discovery's that comes without one. */
private val HomeHeroItem.ratingAsked: Book?
    get() = (this as? HomeHeroItem.Discovery)?.suggestion?.takeIf { it.chartKey == null }?.tile?.takeIf { it.communityRating == null }

/**
 * One page of the Home hero: a release, a discovery, the page that shows how far a shelf just begun
 * is from its first selection, the page that asks for a rating, or, last, one thing the reader has
 * not set up yet: Audible, Kindle or a first friend.
 */
sealed interface HomeHeroItem {
    val id: String

    /** A book a friend finished and recommended to the reader: it leads. */
    data class Recommendation(val recommendation: ReceivedRecommendation) : HomeHeroItem {
        override val id: String get() = "recommendation-${recommendation.id}"
    }

    data class Release(val release: HomeRelease) : HomeHeroItem {
        override val id: String get() = "release-${release.id}"
    }

    data class Discovery(val suggestion: Suggestion) : HomeHeroItem {
        override val id: String get() = "discovery-${suggestion.id}"
    }

    data class NeedsRatings(val month: String) : HomeHeroItem {
        override val id: String get() = "needs-ratings-$month"
    }

    /** Too few books on the shelf for a selection yet: what it will bring, and how many are missing. */
    data class FewBooks(val goal: SelectionGoal) : HomeHeroItem {
        // Not by its count, which moves in place as books are added.
        override val id: String get() = "few-books-${goal.month}"
    }

    /** Something to set up, after every other page. */
    data class Prompt(val prompt: HomePrompt) : HomeHeroItem {
        override val id: String get() = "prompt-${prompt.name.lowercase()}"
    }

    companion object {
        const val RELEASE_WINDOW = 6
        const val RECENT_WINDOW = 6

        /** How many popular books follow the discoveries: the rail of Découvrir holds the rest. */
        const val POPULAR_LIMIT = 3

        /**
         * Whether a page at `index` is close enough to the one shown for its readers' rating to be
         * asked: the page and its neighbours, so a swipe never waits and the line never asks for all.
         */
        fun prefetchesRating(index: Int, shown: Int): Boolean = abs(index - shown) <= 1

        /**
         * Releases of the week around today first, then the month's discoveries. A month with no
         * selection for want of a rated book closes on its page, one for want of books says so before
         * the popular ones; one whose discoveries ran out has none. The prompt comes last. A release out that the alert tapped told stays in the line
         * however long ago it came out: an alert may be two weeks behind the day.
         */
        fun items(
            releases: List<HomeRelease>,
            discoveries: List<Suggestion>,
            needsRatingsMonth: String? = null,
            seen: Set<String> = emptySet(),
            prompt: HomePrompt? = null,
            today: LocalDate = LocalDate.now(),
            /** The books friends recommended: they lead. */
            recommendations: List<ReceivedRecommendation> = emptyList(),
            told: HeroFocus? = null,
            /** The books the store charts of the reader's genres make popular, after the discoveries. */
            popular: List<Suggestion> = emptyList(),
            selectionGoal: SelectionGoal? = null,
        ): List<HomeHeroItem> {
            val month = "%04d-%02d".format(today.year, today.monthValue)
            val out = mutableListOf<Pair<HomeRelease, Long>>()
            val thisMonth = mutableListOf<HomeRelease>()
            val coming = mutableListOf<Pair<HomeRelease, Long>>()
            for (release in releases) {
                if (release.id in seen) continue
                val date = release.date ?: continue
                // A favourite author's work to come stays in "Prochaines sorties": the hero tells it
                // once out, as the morning alert does, whose tap opens here.
                if (release is HomeRelease.Announced && (daysFromToday(date, today) ?: 1) > 0) continue
                if (date.length == 7) {
                    if (date == month) thisMonth += release
                    continue
                }
                val days = daysFromToday(date, today) ?: continue
                if (days > 0) {
                    if (days <= RELEASE_WINDOW) coming += release to days
                } else if (-days <= RECENT_WINDOW || date.startsWith(month) || told?.names(release) == true) {
                    out += release to days
                }
            }
            val collator = java.text.Collator.getInstance()
            val lined = out.sortedWith { a, b -> if (a.second != b.second) b.second.compareTo(a.second) else collator.compare(a.first.name, b.first.name) }.map { it.first } +
                thisMonth.sortedWith { a, b -> collator.compare(a.name, b.name) } +
                coming.sortedWith { a, b -> if (a.second != b.second) a.second.compareTo(b.second) else collator.compare(a.first.name, b.first.name) }.map { it.first }
            val done = if (discoveries.isEmpty()) {
                needsRatingsMonth?.let { listOf(NeedsRatings(it)) } ?: emptyList()
            } else {
                emptyList()
            }
            val goal = if (discoveries.isEmpty()) listOfNotNull(selectionGoal?.let(::FewBooks)) else emptyList()
            return recommendations.map(::Recommendation) + lined.map(::Release) + discoveries.map(::Discovery) + goal +
                popular.take(POPULAR_LIMIT).map(::Discovery) + done + listOfNotNull(prompt?.let(::Prompt))
        }

        /**
         * The page a release alert opens on: the release it names, a recording before the book of the
         * same title when it told a recording, else the newest one out. Null when none is out.
         */
        fun page(told: HeroFocus, items: List<HomeHeroItem>, today: LocalDate = LocalDate.now()): String? {
            val named = items.filterIsInstance<Release>().filter { told.names(it.release) }
            val exact = named.firstOrNull { (it.release.recordingTitle != null) == told.tellsRecording }
            return (exact ?: named.firstOrNull())?.id ?: newestReleaseOut(items, today)
        }

        /** The page of the newest release out: the first release page, out ones leading. Null when none is out. */
        fun newestReleaseOut(items: List<HomeHeroItem>, today: LocalDate = LocalDate.now()): String? =
            items.filterIsInstance<Release>().firstOrNull { item ->
                val date = item.release.date ?: return@firstOrNull false
                if (date.length == 7) date == "%04d-%02d".format(today.year, today.monthValue) else (daysFromToday(date, today) ?: 1) <= 0
            }?.id

        fun releaseBadge(date: String, today: LocalDate = LocalDate.now()): String {
            val month = "%04d-%02d".format(today.year, today.monthValue)
            val days = if (date.length == 10) daysFromToday(date, today) else null
            if (days == null) return if (date == month) L("Sortie ce mois-ci") else L("Bientôt")
            return when {
                days == 0L -> L("Sortie aujourd'hui")
                days == -1L -> L("Sortie hier")
                days == -2L -> L("Sortie avant-hier")
                days in -RECENT_WINDOW.toLong()..-3L -> L("Sortie cette semaine")
                days < 0 && date.startsWith(month) -> L("Sortie ce mois-ci")
                // An alert tapped keeps its release in the line past the turn of the month: the
                // badge then names the month it came out in.
                days < 0 -> L("Sortie en %@", today.plusDays(days).month.getDisplayName(TextStyle.FULL, Locale.getDefault()))
                days == 1L -> L("Sort demain")
                else -> {
                    val day = today.plusDays(days)
                    val weekday = day.dayOfWeek.getDisplayName(TextStyle.FULL, Locale.getDefault())
                    val week = WeekFields.of(Locale.getDefault())
                    val sameWeek = day.get(week.weekOfWeekBasedYear()) == today.get(week.weekOfWeekBasedYear()) && day.year == today.year
                    if (sameWeek) L("Sort %@", weekday) else L("Sort %@ prochain", weekday)
                }
            }
        }

        fun daysFromToday(date: String, today: LocalDate = LocalDate.now()): Long? {
            val parts = date.split("-").mapNotNull { it.toIntOrNull() }
            if (parts.size != 3) return null
            val day = runCatching { LocalDate.of(parts[0], parts[1], parts[2]) }.getOrNull() ?: return null
            return ChronoUnit.DAYS.between(today, day)
        }
    }
}

/** A discovery as the hero draws its cover. */
val Suggestion.tile: Book
    get() = Book(
        id = "suggestion-$id",
        communityRating = chartRating,
        language = release.language,
        title = title,
        authors = authors,
        format = if (format == com.polyforms.shiori.features.discover.ReleaseFormat.AUDIOBOOK) BookFormat.AUDIOBOOK else BookFormat.BOOK,
        coverURL = coverURL,
        status = ReadingStatus.TO_READ,
    )

private val coverWidth = 124.dp
private val coverHeight = coverWidth * 1.5f
private val topPadding = 26.dp
private val buttonsGap = 22.dp
private val buttonsHeight = 52.dp
private val dotsGap = 22.dp
private val dotsHeight = 7.dp
private val bottomPadding = 2.dp

/** How much of a row's words its width holds. */
private enum class RowFit {
    /** "+ Ajouter" and « Masqué » in words. */
    WORDS,

    /** The round "+": a narrow phone in French, a larger text size. */
    ROUND_ADD,

    /** « Masqué » left to its eye too: the largest text sizes. */
    ICONS,
}

/** How far the hero's wash rises above it, under the figures and the bar. */
val BACKDROP_RISE = 400.dp

/**
 * The Home hero on a phone: a page per release of the week and per discovery of the month,
 * swiped through, each over its own cover's wash.
 */
@Composable
fun HomeHeroCarousel(
    items: List<HomeHeroItem>,
    onOpenRelease: (HomeRelease) -> Unit,
    onOpen: (Suggestion) -> Unit,
    onChoice: suspend (Suggestion, DiscoveryChoice) -> Boolean,
    choices: DiscoveryChoices,
    /** A page whose book was turned down, or taken, and not taken back in time: it leaves the line. */
    onHidden: (HomeHeroItem) -> Unit,
    onSeeRelease: (HomeRelease) -> Unit,
    onUnseeRelease: (HomeRelease) -> Unit,
    /** The books read, to rate them, from the page that asks for a rating: "Autre livre" once the last one finished is offered there. */
    onRate: () -> Unit,
    /** The scan of a whole shelf, from the page that counts the books missing. */
    onScanShelf: () -> Unit = {},
    /** The book finished last, rated straight from the page that asks for a rating: a tap on a star, not a trip to the shelf. */
    lastFinished: Book? = null,
    /** A star tapped on that page, through the same call as the book page's. */
    onRateBook: (Book, Double) -> Unit = { _, _ -> },
    /** A prompt's button: the connection or the invitation it asks for. */
    onPrompt: (HomePrompt) -> Unit = {},
    /** The closed eye on a prompt: turned down, or taken back. Answers whether the server took it: refused, the page stays. */
    onDismissPrompt: suspend (HomePrompt, Boolean) -> Boolean = { _, _ -> true },
    /** A friend's recommendation opened: their copy's page, where it is added. */
    onOpenRecommendation: (ReceivedRecommendation) -> Unit = {},
    /**
     * A choice from a recommendation's "+ Ajouter", or null when its capsule takes the last one
     * back. Answers whether the server took it: the button changes only then.
     */
    onTakeRecommendation: suspend (ReceivedRecommendation, RecommendationTake?) -> Boolean = { _, _ -> true },
    /**
     * A choice from a release's "+ Ajouter", or null when its capsule takes it back. Answers whether
     * the server took it: the button changes only then.
     */
    onTakeRelease: suspend (HomeRelease, RecommendationTake?) -> Boolean = { _, _ -> true },
    /** The closed eye on a recommendation: turned down, or taken back. Answers whether the server took it: refused, the page stays. */
    onDismissRecommendation: suspend (ReceivedRecommendation, Boolean) -> Boolean = { _, _ -> true },
    /** A release's author line: the author's page. */
    onOpenAuthor: (AuthorDestination) -> Unit = {},
    backdropCover: String?,
    discoveryMonth: String,
    /** Changed when a release alert is tapped: the carousel turns to the release it told. */
    focus: HeroFocus? = null,
) {
    // In the page's scheme: white over the covers' darkened colours in dark, the page's ink over
    // their pale wash in light.
    ShioriTheme(dark = Shiori.colors.isDark) {
    val pager = rememberPagerState { items.size }
    val latestItems by rememberUpdatedState(items)
    LaunchedEffect(focus) {
        if (focus == null) return@LaunchedEffect
        // Once the pages are laid out, and the home back on screen: the turn is then seen.
        delay(350)
        val page = HomeHeroItem.page(focus, latestItems) ?: return@LaunchedEffect
        pager.animateScrollToPage(latestItems.indexOfFirst { it.id == page })
    }
    val topHeights = remember { mutableStateMapOf<String, Dp>() }
    val seen = remember { mutableStateMapOf<String, Boolean>() }
    // The stars just given on the rating page, drawn at once.
    var givenRating by remember { mutableStateOf<Double?>(null) }
    // The last book finished, rated there and then while nothing on the shelf is rated.
    val rateLast = lastFinished?.takeIf { it.rating == null }
    val dismissedPrompts = remember { mutableStateMapOf<HomePrompt, Boolean>() }
    // What the reader just took of each recommendation and each release: their buttons say so,
    // filling, until they leave the line.
    val takes = remember { HeroTakes() }
    // The pages whose « Ne pas partager » is ticked, off again once their choice is taken back.
    val hiddenTicks = remember { mutableStateMapOf<String, Boolean>() }
    fun hiddenTick(id: String) = HiddenTick(hiddenTicks[id] == true) { hiddenTicks[id] = it }
    val dismissedRecommendations = remember { mutableStateMapOf<String, Boolean>() }
    val scope = rememberCoroutineScope()
    val still = reduceMotion()

    // A page that had left with a choice and is put forward again starts afresh: what was made of it
    // was undone since.
    val ids = items.map { it.id }
    val lined = remember { mutableStateOf(ids.toSet()) }
    LaunchedEffect(ids) {
        for (item in items.filter { it.id !in lined.value }) {
            when (item) {
                is HomeHeroItem.Release, is HomeHeroItem.Recommendation -> {
                    takes.forget(item.id)
                    hiddenTicks.remove(item.id)
                }
                is HomeHeroItem.Discovery -> choices.forgetTaken(item.suggestion.id)
                is HomeHeroItem.NeedsRatings, is HomeHeroItem.FewBooks, is HomeHeroItem.Prompt -> Unit
            }
        }
        lined.value = ids.toSet()
    }

    // The pager composes the page shown alone: its neighbours' ratings are asked ahead of the swipe.
    val ratingSource = LocalCommunityRating.current
    LaunchedEffect(ids, pager.currentPage, ratingSource) {
        if (ratingSource == null) return@LaunchedEffect
        latestItems.filterIndexed { index, _ -> HomeHeroItem.prefetchesRating(index, pager.currentPage) }
            .mapNotNull { it.ratingAsked }
            .forEach { book -> launch { ratingSource(book) } }
    }

    // The page shown leaves the line once its neighbour has slid into its place: the next one, or the
    // one before for the last.
    fun hide(item: HomeHeroItem) {
        scope.launch {
            val index = latestItems.indexOfFirst { it.id == item.id }
            if (index >= 0 && latestItems.size > 1) {
                val neighbour = if (index + 1 < latestItems.size) index + 1 else index - 1
                try {
                    if (still) pager.scrollToPage(neighbour) else pager.animateScrollToPage(neighbour, animationSpec = tween(550))
                } catch (taken: CancellationException) {
                    // The reader's finger took the pager over: wait for where it lets go.
                    ensureActive()
                    snapshotFlow { pager.isScrollInProgress }.first { !it }
                }
                // Swiped back to meanwhile: its fill starts over there.
                if (latestItems.getOrNull(pager.currentPage)?.id == item.id) return@launch
            }
            onHidden(item)
        }
    }
    // What a page's eye does once pressed, and its "+ Ajouter" once a choice was made: the fill moves
    // while the page is the one shown, then the page leaves.
    fun hiding(item: HomeHeroItem, showsWord: Boolean = true) =
        Hiding(showsWord, isShown = items.getOrNull(pager.currentPage)?.id == item.id) { hide(item) }

    // The eye: turned down, or taken back, at once; refused, it goes back and the button shakes.
    suspend fun turnDown(recommendation: ReceivedRecommendation, dismissed: Boolean) {
        dismissedRecommendations[recommendation.id] = dismissed
        if (!onDismissRecommendation(recommendation, dismissed)) dismissedRecommendations[recommendation.id] = !dismissed
    }
    suspend fun turnDown(prompt: HomePrompt, dismissed: Boolean) {
        dismissedPrompts[prompt] = dismissed
        if (!onDismissPrompt(prompt, dismissed)) dismissedPrompts[prompt] = !dismissed
    }
    val density = LocalDensity.current
    val shownId = items.getOrNull(pager.currentPage)?.id
    val top = maxOf(coverHeight, shownId?.let { topHeights[it] } ?: 0.dp)
    val height by animateDpAsState(topPadding + top + buttonsGap + buttonsHeight + dotsGap + dotsHeight + bottomPadding, Motion.snappy(), label = "hero")

    fun backdrop(item: HomeHeroItem?): String? = when (item) {
        is HomeHeroItem.Release -> releaseTile(item.release).coverURL
        is HomeHeroItem.Discovery -> item.suggestion.tile.coverURL
        is HomeHeroItem.Recommendation -> item.recommendation.coverURL
        is HomeHeroItem.NeedsRatings -> rateLast?.coverURL ?: backdropCover
        else -> backdropCover
    }
    val shown = items.getOrNull(pager.currentPage)
    // Turned down from the eye: black and white, cover and wash, as on a discovery's page.
    val turnedDown = when (shown) {
        is HomeHeroItem.Discovery -> choices.isTurnedDown(shown.suggestion)
        is HomeHeroItem.Recommendation -> dismissedRecommendations[shown.recommendation.id] == true
        is HomeHeroItem.Release -> seen[shown.release.id] == true
        is HomeHeroItem.Prompt -> dismissedPrompts[shown.prompt] == true
        is HomeHeroItem.NeedsRatings, is HomeHeroItem.FewBooks, null -> false
    }
    val saturation = animateFloatAsState(if (turnedDown) 0f else 1f, tween(600), label = "turnedDown")
    Box(Modifier.fillMaxWidth().height(height)) {
        Crossfade(backdrop(shown), Modifier.saturation { saturation.value }, label = "backdrop") { url ->
            CoverBackdrop(url, Modifier.fillMaxWidth().requiredHeight(height + BACKDROP_RISE).offset(y = -BACKDROP_RISE / 2), fadeHeight = 240.dp)
        }
        HorizontalPager(pager, Modifier.fillMaxSize(), key = { items[it].id }) { index ->
            val item = items[index]
            Box(Modifier.fillMaxSize()) {
                Column(
                    Modifier.fillMaxSize().padding(start = 20.dp, end = 20.dp, top = topPadding, bottom = dotsGap + dotsHeight + bottomPadding),
                ) {
                    Box(Modifier.onSizeChanged { topHeights[item.id] = with(density) { it.height.toDp() } }) {
                        when (item) {
                            is HomeHeroItem.Recommendation -> RecommendationTop(
                                item.recommendation,
                                isDismissed = dismissedRecommendations[item.recommendation.id] == true,
                            ) { onOpenRecommendation(item.recommendation) }
                            is HomeHeroItem.Release -> ReleaseTop(
                                item.release,
                                isSeen = seen[item.release.id] == true,
                                onOpen = { onOpenRelease(item.release) },
                                onOpenAuthor = onOpenAuthor,
                            )
                            is HomeHeroItem.Discovery -> DiscoveryTop(
                                item.suggestion,
                                discoveryMonth,
                                isTurnedDown = choices.isTurnedDown(item.suggestion),
                            ) { onOpen(item.suggestion) }
                            is HomeHeroItem.NeedsRatings -> if (rateLast != null) {
                                RateLastTop(rateLast, item.month, givenRating) { stars ->
                                    givenRating = stars
                                    onRateBook(rateLast, stars)
                                }
                            } else {
                                ClosingTop(
                                    StackMark.Symbol("star.fill"),
                                    MonthlyDiscoveries.title(item.month),
                                    L("Notez vos lectures"),
                                    L("Donnez des étoiles ou un cœur à vos lectures pour recevoir vos livres du mois"),
                                )
                            }
                            is HomeHeroItem.FewBooks -> FewBooksTop(item.goal, isShown = shownId == item.id)
                            is HomeHeroItem.Prompt -> ClosingTop(
                                item.prompt.mark,
                                item.prompt.badge,
                                item.prompt.title,
                                item.prompt.pitch,
                                isDismissed = dismissedPrompts[item.prompt] == true,
                            )
                        }
                    }
                    Spacer(Modifier.weight(1f))
                    Row(Modifier.fillMaxWidth().height(buttonsHeight), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        when (item) {
                            is HomeHeroItem.Recommendation -> {
                                // "+ Ajouter", the one button of every book the reader does not
                                // hold, at its own width, and the barred eye that turns it down.
                                val recommendation = item.recommendation
                                val isDismissed = dismissedRecommendations[recommendation.id] == true
                                val done = takes.state(item.id, recommendation.serverState)
                                val isLeaving = takes.isTakenHere(item.id)
                                fun take(choice: RecommendationTake?) {
                                    if (choice == null) hiddenTicks.remove(item.id)
                                    takes.take(item.id, choice) { onTakeRecommendation(recommendation, it) }
                                }
                                AddMenuLeaving(!isDismissed) {
                                    AddMenuButton(
                                        bookAddMenu(
                                            formats = recommendation.format.takenAs,
                                            owned = false,
                                            awaitable = recommendation.awaitableFormats,
                                            wished = false,
                                            hidden = hiddenTick(item.id),
                                            onAdd = { status, format, hidden -> take(RecommendationTake.Add(status, format, hidden)) },
                                            onWish = { format -> take(RecommendationTake.Wish(format)) },
                                            onAwait = { format -> take(RecommendationTake.AwaitEdition(format)) },
                                            wishable = recommendation.wishableFormats,
                                        ),
                                        Modifier.testTag("home-recommendation-add"),
                                        size = AddMenuSize.PAGE,
                                        done = done,
                                        refusals = takes.refusals[item.id] ?: 0,
                                        // Only a choice made from here is taken back from here: the
                                        // server's own "in the wish list" names no wish to remove.
                                        onUndo = if (isLeaving) ({ take(null) }) else null,
                                        leaving = if (isLeaving) hiding(item) else null,
                                    )
                                }
                                val locked = done != null && !isDismissed
                                AddMenuLeaving(!isLeaving) {
                                    NotInterestedToggle(
                                        isOn = isDismissed,
                                        modifier = Modifier.testTag("home-recommendation-dismiss").graphicsLayer { alpha = if (locked) 0.45f else 1f },
                                        size = AddMenuSize.PAGE,
                                        hiding = hiding(item),
                                    ) { dismissed -> if (!locked) turnDown(recommendation, dismissed) }
                                }
                                // The row keeps to the left edge, as on every book page.
                                Spacer(Modifier.weight(1f))
                            }
                            is HomeHeroItem.Release -> {
                                val release = item.release
                                val isSeen = seen[release.id] == true
                                val done = takes.state(item.id, release.awaitedState)
                                val isLeaving = takes.isTakenHere(item.id)
                                fun take(choice: RecommendationTake?) {
                                    if (choice == null) hiddenTicks.remove(item.id)
                                    takes.take(item.id, choice) { onTakeRelease(release, it) }
                                }
                                // The row keeps to the left edge, as the discovery's does.
                                ButtonsRow(listOf(done, isSeen, isLeaving), Modifier.weight(1f)) { fit, isAtRest ->
                                    ReleaseButtons(
                                        release,
                                        fit,
                                        done = if (isAtRest) release.awaitedState else done,
                                        isSeen = isSeen && !isAtRest,
                                        isLeaving = isLeaving && !isAtRest,
                                        refusals = takes.refusals[item.id] ?: 0,
                                        hiding = hiding(item, showsWord = fit != RowFit.ICONS),
                                        hidden = hiddenTick(item.id),
                                        onOpen = { onOpenRelease(release) },
                                        onTake = ::take,
                                        onSee = { hide ->
                                            seen[release.id] = hide
                                            if (hide) onSeeRelease(release) else onUnseeRelease(release)
                                        },
                                    )
                                }
                            }
                            is HomeHeroItem.Discovery -> {
                                // "Découvrir" at its own width, white, then the discovery's own buttons
                                // on glass.
                                val suggestion = item.suggestion
                                ButtonsRow(listOf(choices.mark(suggestion), choices.isTakenHere(suggestion)), Modifier.weight(1f)) { fit, isAtRest ->
                                    val leaving = hiding(item, showsWord = fit != RowFit.ICONS)
                                    ActionButton({ onOpen(suggestion) }, size = ActionSize.LARGE) { ActionLabel(L("Découvrir"), "sparkles", ActionSize.LARGE.side) }
                                    DiscoveryButtons(
                                        suggestion,
                                        if (isAtRest) untouched else choices,
                                        onChoice,
                                        look = if (fit == RowFit.WORDS) DiscoveryAddLook.HERO else DiscoveryAddLook.ROUND,
                                        hiding = leaving,
                                        leaving = leaving,
                                    )
                                }
                            }
                            is HomeHeroItem.FewBooks -> {
                                HeroButton(L("Scanner une étagère"), "books.vertical.fill", Modifier.testTag("home-few-books-scan"), onScanShelf)
                                Spacer(Modifier.weight(1f))
                            }
                            is HomeHeroItem.NeedsRatings -> {
                                if (rateLast != null) {
                                    ActionButton(onRate, fill = ActionFill.GLASS, size = ActionSize.LARGE) { ActionLabel(L("Autre livre"), "text.alignleft", ActionSize.LARGE.side) }
                                } else {
                                    HeroButton(L("Noter mes lectures"), "star.fill", onClick = onRate)
                                }
                                Spacer(Modifier.weight(1f))
                            }
                            is HomeHeroItem.Prompt -> {
                                HeroButton(item.prompt.action, null, Modifier.testTag("home-prompt-action")) { onPrompt(item.prompt) }
                                // Turned down, the eye widens into « Masqué »; pressed again in time, the
                                // prompt comes back.
                                ActionToggle(
                                    isOn = dismissedPrompts[item.prompt] == true,
                                    symbol = "eye.slash",
                                    turnOnLabel = L("Pas intéressé"),
                                    turnOffLabel = L("Plus intéressé"),
                                    modifier = Modifier.testTag("home-prompt-dismiss"),
                                    gesture = IconGesture.BLINK,
                                    hiding = hiding(item),
                                ) { dismissed -> turnDown(item.prompt, dismissed) }
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }
        if (items.size > 1) {
            PageDots(items.size, pager.currentPage, Modifier.align(Alignment.BottomCenter).padding(bottom = bottomPadding))
        }
    }

}
}

/** No choice made: what a row at rest is measured with. */
private val untouched by lazy { DiscoveryChoices() }

/** What the server knows of a recommendation: held already, or on the wish list. */
private val ReceivedRecommendation.serverState: TakenState?
    get() = when {
        inLibrary -> TakenState.Owned
        wished -> TakenState.Wished
        else -> null
    }

/**
 * A page's buttons, to the left edge as on every book page. The widest row is measured at rest
 * whatever its state: once "+ Ajouter" has left it, it would fit again where the round one was drawn,
 * and the words would come back. The rows measured are never drawn: a fresh one per [state], so
 * nothing in it ever plays.
 */
@Composable
private fun ButtonsRow(state: Any?, modifier: Modifier = Modifier, buttons: @Composable RowScope.(fit: RowFit, isAtRest: Boolean) -> Unit) {
    @Composable
    fun Buttons(fit: RowFit, isAtRest: Boolean) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) { buttons(fit, isAtRest) }
    }
    FitsOrElse(probe = { key(state) { Buttons(RowFit.WORDS, true) } }, modifier) { holdsWords ->
        FitsOrElse(probe = { key(state) { Buttons(RowFit.ROUND_ADD, false) } }) { holdsRound ->
            Buttons(if (holdsWords) RowFit.WORDS else if (holdsRound) RowFit.ROUND_ADD else RowFit.ICONS, false)
        }
    }
}

/**
 * "Voir la sortie", white, then "+ Ajouter" on glass with the menu every book the reader does not
 * hold opens, then the closed eye alone, which takes the release out of the line; all three to the
 * left. "+ Ajouter" in words where the row holds it, the round "+" where it does not.
 */
@Composable
private fun RowScope.ReleaseButtons(
    release: HomeRelease,
    fit: RowFit,
    done: TakenState?,
    isSeen: Boolean,
    /** A choice made here fills its capsule: the release leaves with it. */
    isLeaving: Boolean,
    refusals: Int,
    hiding: Hiding,
    /** « Ne pas partager », at the head of the menu. */
    hidden: HiddenTick,
    onOpen: () -> Unit,
    /** A choice from the menu, or null to take the last one back. */
    onTake: (RecommendationTake?) -> Unit,
    onSee: (Boolean) -> Unit,
) {
    val isRound = fit != RowFit.WORDS
    HeroButton(L("Voir la sortie"), "calendar", onClick = onOpen)
    AddMenuLeaving(!isSeen) {
        AddMenuButton(
            bookAddMenu(
                formats = release.takenFormats,
                owned = false,
                awaitable = emptyList(),
                wished = false,
                hidden = hidden,
                onAdd = { status, format, isHidden -> onTake(RecommendationTake.Add(status, format, isHidden)) },
                onWish = { format -> onTake(RecommendationTake.Wish(format)) },
                onAwait = { format -> onTake(RecommendationTake.AwaitEdition(format)) },
                // A recording announced is wished for as it is.
                language = release.draft?.takeIf { it.format != BookFormat.AUDIOBOOK }?.language,
            ),
            Modifier.testTag("home-release-add"),
            size = AddMenuSize.PAGE,
            isRound = isRound,
            isGlass = true,
            saysDoneByIcon = isRound,
            done = done,
            isDisabled = done == null && release.draft == null,
            refusals = refusals,
            // A choice made here is taken back from here, and so is an edition awaited before: its
            // capsule offers to stop awaiting it.
            onUndo = if (done != null) ({ onTake(null) }) else null,
            leaving = if (isLeaving) hiding else null,
        )
    }
    // Pressed, it widens into « Masqué », which the ink fills until the release leaves; pressed again,
    // the release comes back. Gone while a choice fills beside it: the release leaves anyway.
    AddMenuLeaving(!isLeaving) {
        ActionToggle(
            isOn = isSeen,
            symbol = "eye.slash",
            turnOnLabel = L("Ne plus afficher"),
            turnOffLabel = L("Afficher à nouveau"),
            modifier = Modifier.testTag("home-release-seen"),
            size = AddMenuSize.PAGE.height,
            gesture = IconGesture.BLINK,
            hiding = hiding,
        ) { onSee(it) }
    }
}

/** A hero page's first action: white, 50 high, as wide as the room beside the round buttons. */
@Composable
// At its own width, as "Découvrir": a full-width button weighed on the page.
private fun HeroButton(title: String, symbol: String?, modifier: Modifier = Modifier, onClick: () -> Unit) {
    ActionButton(onClick, modifier, size = ActionSize.LARGE) { ActionLabel(title, symbol, ActionSize.LARGE.side) }
}

@Composable
private fun Badge(text: String) {
    Text(
        text,
        style = Shiori.type.footnote.copy(fontWeight = FontWeight.SemiBold),
        color = heroInk(),
        modifier = Modifier.background(pageInk(0.16f), CircleShape).border(0.5.dp, pageInk(0.28f), CircleShape)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

@Composable
private fun ReleaseTop(release: HomeRelease, isSeen: Boolean, onOpen: () -> Unit, onOpenAuthor: (AuthorDestination) -> Unit) {
    val tile = releaseTile(release)
    val date = release.date
    val countdown = date?.takeIf { it.length == 10 && (HomeHeroItem.daysFromToday(it) ?: 0) > 0 }?.let { ReleaseDateText.countdown(it) }
    // An author whose page is known gets a line of their own, with its chevron; the tome then goes
    // under it. The tome said again under a title that carries it ("Frieren, tome 15") says nothing.
    val author = release.authorPage
    val volume = tile.series?.takeUnless { tile.title.contains(it.name, ignoreCase = true) }?.volume?.let { L("Tome %lld", it) }
    val meta = listOfNotNull(if (author == null) tile.authorLine else null, volume).filter { it.isNotEmpty() }.joinToString(" · ")
    // To come or just out: the badge says "ce mois-ci", the leaf the day.
    val leafDate = date?.takeIf { it.length == 10 && (ReleaseDateText.isUpcoming(it) || ReleaseDateText.isRecentDay(it)) }
    Box {
        // The series named again under a title that already carries it ("Frieren, tome 15") says nothing.
        val reason = tile.series?.name?.takeUnless { tile.title.contains(it, ignoreCase = true) }
        PageTop(
            tile,
            date?.let { HomeHeroItem.releaseBadge(it) } ?: L("Bientôt"),
            tile.title,
            meta,
            reason,
            countdown,
            leavesRoom = leafDate != null,
            isTurnedDown = isSeen,
            author = author,
            onOpenAuthor = onOpenAuthor,
            isOnWishlist = release.awaitedState != null,
            onOpen = onOpen,
        )
        if (leafDate != null) Box(Modifier.align(Alignment.TopEnd)) { ReleaseDateBadge(leafDate, onGlass = true) }
    }
}

/**
 * A book a friend pressed on the reader: their face and first name in the badge, the title and
 * author, then their words in a bubble as Messages draws a friend's.
 */
@Composable
private fun RecommendationTop(recommendation: ReceivedRecommendation, isDismissed: Boolean, onOpen: () -> Unit) {
    val saturation = animateFloatAsState(if (isDismissed) 0f else 1f, tween(600), label = "recommendationDismissed")
    Row(Modifier.plainClickable(onClick = onOpen), horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        BookCover(recommendation.cover, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)).saturation { saturation.value }, showsAudioTag = false, isBound = true)
        Column(Modifier.weight(1f)) {
            Row(
                Modifier
                    .background(pageInk(0.16f), CircleShape)
                    .border(0.5.dp, pageInk(0.28f), CircleShape)
                    .padding(start = 3.dp, end = 10.dp, top = 3.dp, bottom = 3.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AccountAvatarView(recommendation.avatar, recommendation.friendName, 22.dp)
                Text(
                    L("Conseillé par %@", recommendation.friendName),
                    style = Shiori.type.footnote.copy(fontWeight = FontWeight.SemiBold),
                    color = heroInk(),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(recommendation.title, style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = heroInk(), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
            Text(
                recommendation.authors.joinToString(", "),
                style = Shiori.type.subheadline,
                color = heroInk(0.85f),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 5.dp),
            )
            if (!coverTagsAreEmpty(recommendation.cover.language, recommendation.cover.format == BookFormat.AUDIOBOOK)) {
                Box(Modifier.padding(top = 8.dp)) { CoverTags(recommendation.cover, isFrosted = false) }
            }
            Text(
                L("Je te le conseille."),
                style = Shiori.type.subheadline,
                color = heroInk(),
                modifier = Modifier
                    .padding(start = 6.dp, top = 10.dp)
                    .background(pageInk(0.16f), RoundedCornerShape(18.dp))
                    .padding(horizontal = 12.dp, vertical = 7.dp),
            )
        }
    }
}

@Composable
private fun DiscoveryTop(suggestion: Suggestion, month: String, isTurnedDown: Boolean, onOpen: () -> Unit) {
    val isPopular = suggestion.chartKey != null
    PageTop(
        suggestion.tile,
        when {
            !isPopular -> MonthlyDiscoveries.badge(month)
            else -> suggestion.release.genre?.let { L("Populaire · %@", it.shortLabel) } ?: popularTitle()
        },
        suggestion.title,
        suggestion.authors.joinToString(", "),
        reason = null,
        countdown = null,
        leavesRoom = false,
        isTurnedDown = isTurnedDown,
        whyChosen = suggestion.takeIf { !isPopular },
        onOpen = onOpen,
    )
}

@Composable
private fun PageTop(
    cover: Book,
    badge: String,
    title: String,
    meta: String,
    reason: String?,
    countdown: String?,
    leavesRoom: Boolean,
    isTurnedDown: Boolean = false,
    /** A discovery says why at a glance — the reader's own books — within the cover's height; the full sentence stays on its page. */
    whyChosen: Suggestion? = null,
    /** The author on a line of their own that opens their page. */
    author: AuthorDestination? = null,
    onOpenAuthor: (AuthorDestination) -> Unit = {},
    /** Put forward because the reader awaits it: said under the author. */
    isOnWishlist: Boolean = false,
    onOpen: () -> Unit,
) {
    // Turned down from the eye: black and white, as on its page.
    val saturation = animateFloatAsState(if (isTurnedDown) 0f else 1f, tween(600), label = "coverTurnedDown")
    Row(Modifier.plainClickable(onClick = onOpen), horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        BookCover(cover, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)).saturation { saturation.value }, showsAudioTag = false, isBound = true)
        Column(Modifier.weight(1f).padding(end = if (leavesRoom) 58.dp else 0.dp)) {
            Badge(badge)
            Text(title, style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = heroInk(), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
            // As the book page heads its author: a chevron after the name, which opens their page.
            if (author != null) {
                Row(
                    Modifier
                        .testTag("home-release-author")
                        .plainClickable { onOpenAuthor(author) }
                        .semantics(mergeDescendants = true) { onClick(L("Ouvre la fiche de l'auteur"), null) }
                        .padding(top = 5.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(author.name, style = Shiori.type.subheadline, color = heroInk(0.85f), maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    Icon(Symbol("chevron.right"), null, Modifier.size(12.dp), tint = heroInk(0.6f))
                }
            }
            if (meta.isNotEmpty()) {
                Text(
                    meta,
                    style = Shiori.type.subheadline,
                    color = heroInk(0.85f),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = if (author == null) 5.dp else 2.dp),
                )
            }
            if (isOnWishlist) WishlistLine(Shiori.type.subheadline, heroInk(0.85f), Modifier.padding(top = 5.dp))
            if (whyChosen != null || cover.communityRating != null) com.polyforms.shiori.shared.components.molecules.CommunityRatingLine(cover)
            if (!reason.isNullOrEmpty()) {
                Text(reason, style = Shiori.type.subheadline, color = heroInk(0.7f), modifier = Modifier.padding(top = 8.dp))
            }
            if (whyChosen != null) SuggestionWhyLine(whyChosen, Modifier.padding(top = 10.dp))
            val isAudio = cover.format == BookFormat.AUDIOBOOK
            if (!coverTagsAreEmpty(cover.language, isAudio) || countdown != null) {
                Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    CoverTags(cover, isFrosted = false)
                    if (countdown != null) OutlinedTag(countdown, isFrosted = false)
                }
            }
        }
    }
}

/**
 * Nothing on the shelf rated, and a book finished: the page asks for its stars there and then, five
 * outlined stars a tap fills, the book's cover and title in place of a blank one.
 */
@Composable
private fun RateLastTop(book: Book, month: String, given: Double?, onRate: (Double) -> Unit) {
    val meta = listOfNotNull(book.authorLine, book.finishedAt?.let { PosterLabel.readOn(it, Instant.now()) }).filter { it.isNotEmpty() }.joinToString(" · ")
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        BookCover(book, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)), showsAudioTag = false, isBound = true)
        Column(Modifier.weight(1f)) {
            Badge(MonthlyDiscoveries.title(month))
            Text(book.title, style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = heroInk(), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
            if (meta.isNotEmpty()) {
                Text(meta, style = Shiori.type.subheadline, color = heroInk(0.85f), maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 5.dp))
            }
            if (!coverTagsAreEmpty(book.language, book.format == BookFormat.AUDIOBOOK)) {
                Box(Modifier.padding(top = 8.dp)) { CoverTags(book, isFrosted = false) }
            }
            Text(L("Qu'en avez-vous pensé ?"), style = Shiori.type.subheadline, color = heroInk(0.7f), modifier = Modifier.padding(top = 8.dp))
            // Five stars, each its own 40 dp target: tapped, the stars up to it fill and the rating
            // leaves for the server.
            Row(Modifier.padding(top = 6.dp).offset(x = (-8).dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                for (star in 1..5) {
                    val isOn = star <= (given ?: 0.0)
                    Box(
                        Modifier.size(40.dp)
                            .semantics(mergeDescendants = true) {
                                contentDescription = if (star == 1) L("1 étoile") else L("%lld étoiles", star)
                                selected = isOn
                            }
                            .plainClickable { onRate(star.toDouble()) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Symbol(if (isOn) "star.fill" else "star"), null, Modifier.size(26.dp), tint = heroInk())
                    }
                }
            }
        }
    }
}

@Composable
private fun ClosingTop(
    mark: StackMark,
    badge: String,
    title: String,
    line: String,
    /** Turned down from the eye: black and white. */
    isDismissed: Boolean = false,
) {
    val saturation = animateFloatAsState(if (isDismissed) 0f else 1f, tween(600), label = "promptDismissed")
    StackTop(badge, title, line) { DoneStack(mark, Modifier.size(coverWidth, coverHeight).saturation { saturation.value }) }
}

/**
 * A shelf just begun: where the cover would stand, how far the shelf is from its first selection;
 * beside it the month and what the selection will bring.
 */
@Composable
private fun FewBooksTop(goal: SelectionGoal, isShown: Boolean) = StackTop(
    MonthlyDiscoveries.title(goal.month),
    L("Vos livres du mois"),
    L("Des lectures choisies d'après vos goûts, chaque mois, dès que la bibliothèque compte %lld livres.", goal.required),
) {
    Box(Modifier.size(coverWidth, coverHeight), contentAlignment = Alignment.Center) {
        SelectionGoalStack(goal.held, goal.required, Modifier.requiredSize(150.dp, 206.dp).scale(0.84f), isShown = isShown)
    }
}

/** A stack of blank covers where the cover would stand, and what it says beside it. */
@Composable
private fun StackTop(badge: String, title: String, line: String, stack: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        stack()
        Column(Modifier.weight(1f)) {
            Badge(badge)
            Text(title, style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = heroInk(), modifier = Modifier.padding(top = 10.dp))
            Text(line, style = Shiori.type.subheadline, color = heroInk(0.75f), modifier = Modifier.padding(top = 8.dp))
        }
    }
}

/** What the front cover of a `DoneStack` carries: a symbol, or a service's logo. */
sealed interface StackMark {
    data class Symbol(val name: String) : StackMark
    data class Logo(@DrawableRes val drawable: Int) : StackMark
}

/** Three blank covers fanned out, a symbol on the front one. */
@Composable
fun DoneStack(symbol: String, modifier: Modifier = Modifier, scale: Float = 0.84f) =
    DoneStack(StackMark.Symbol(symbol), modifier, scale)

/** Three blank covers fanned out, a symbol or a logo on the front one. */
@Composable
fun DoneStack(mark: StackMark, modifier: Modifier = Modifier, scale: Float = 0.84f) {
    Box(modifier, contentAlignment = Alignment.Center) {
        BlankCover(Modifier.offset(x = (-14).dp * scale, y = 4.dp * scale).rotate(-7f), scale)
        BlankCover(Modifier.offset(x = 14.dp * scale, y = 6.dp * scale).rotate(6f), scale)
        Box(contentAlignment = Alignment.Center) {
            // No elevation: Android draws it from the outline, whole, through the glassy fill,
            // where SwiftUI's shadow of a cover this clear barely shows.
            BlankCover(scale = scale)
            when (mark) {
                is StackMark.Symbol -> Icon(Symbol(mark.name), null, Modifier.size(40.dp * scale), tint = heroInk(0.92f))
                is StackMark.Logo -> Icon(painterResource(mark.drawable), null, Modifier.size(60.dp * scale), tint = heroInk(0.92f))
            }
        }
    }
}

private val HomePrompt.mark: StackMark
    get() = when (this) {
        HomePrompt.AUDIBLE -> StackMark.Logo(R.drawable.logo_audible)
        HomePrompt.KINDLE -> StackMark.Logo(R.drawable.logo_kindle)
        HomePrompt.FRIENDS -> StackMark.Symbol("person.badge.plus")
    }

private val HomePrompt.badge: String
    get() = when (this) {
        HomePrompt.AUDIBLE -> "Audible"
        HomePrompt.KINDLE -> "Kindle"
        HomePrompt.FRIENDS -> L("Amis")
    }

private val HomePrompt.title: String
    get() = when (this) {
        HomePrompt.AUDIBLE -> L("Vos livres audio, ici")
        HomePrompt.KINDLE -> L("Votre Kindle, rangé")
        HomePrompt.FRIENDS -> L("Lisez avec vos amis")
    }

private val HomePrompt.pitch: String
    get() = when (this) {
        HomePrompt.AUDIBLE -> L("Connectez Audible : vos écoutes rejoignent la bibliothèque avec leur série et l'avancement, sans rien scanner.")
        HomePrompt.KINDLE -> L("Connectez Kindle : vos ebooks arrivent avec couverture et série, et ceux que vous avez finis sont marqués lus.")
        HomePrompt.FRIENDS -> L("Invitez un ami : voyez ce qu'il lit et ses coups de cœur, et piochez dans sa bibliothèque.")
    }

private val HomePrompt.action: String
    get() = when (this) {
        HomePrompt.AUDIBLE -> L("Connecter Audible")
        HomePrompt.KINDLE -> L("Connecter Kindle")
        HomePrompt.FRIENDS -> L("Inviter")
    }

@Preview(showBackground = true)
@Composable
private fun HomeHeroCarouselPromptsPreview() = PreviewSurface {
    HomeHeroCarousel(
        items = listOf(HomeHeroItem.FewBooks(SelectionGoal.preview)) + HomePrompt.entries.map(HomeHeroItem::Prompt),
        onOpenRelease = {},
        onOpen = {},
        onChoice = { _, _ -> true },
        choices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
        onHidden = {},
        onSeeRelease = {},
        onUnseeRelease = {},
        onRate = {},
        backdropCover = null,
        discoveryMonth = DebugFixtures.discoveries.month,
    )
}

@Preview(showBackground = true)
@Composable
private fun HomeHeroCarouselPreview() = PreviewSurface {
    HomeHeroCarousel(
        items = listOf(
            HomeHeroItem.Release(com.polyforms.shiori.features.home.HomeRelease.Volume(com.polyforms.shiori.features.discover.DiscoveryVolume(DebugFixtures.sagas[0], DebugFixtures.announcedVolume))),
            HomeHeroItem.Discovery(DebugFixtures.discoveries.suggestions[0]),
        ),
        onOpenRelease = {},
        onOpen = {},
        onChoice = { _, _ -> true },
        choices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
        onHidden = {},
        onSeeRelease = {},
        onUnseeRelease = {},
        onRate = {},
        backdropCover = null,
        discoveryMonth = DebugFixtures.discoveries.month,
    )
}

@Preview(showBackground = true)
@Composable
private fun HomeHeroCarouselRecommendationPreview() = PreviewSurface {
    HomeHeroCarousel(
        items = listOf(HomeHeroItem.Recommendation(ReceivedRecommendation.preview), HomeHeroItem.Discovery(DebugFixtures.discoveries.suggestions[0])),
        onOpenRelease = {},
        onOpen = {},
        onChoice = { _, _ -> true },
        choices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
        onHidden = {},
        onSeeRelease = {},
        onUnseeRelease = {},
        onRate = {},
        backdropCover = null,
        discoveryMonth = DebugFixtures.discoveries.month,
    )
}

package com.polyforms.shiori.features.home.components.organisms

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
import androidx.compose.ui.platform.LocalWindowInfo
import com.polyforms.shiori.features.friends.ReceivedRecommendation
import androidx.compose.ui.graphics.graphicsLayer
import com.polyforms.shiori.shared.components.molecules.AddMenuButton
import com.polyforms.shiori.shared.components.molecules.AddMenuSize
import com.polyforms.shiori.shared.components.molecules.NotInterestedToggle
import com.polyforms.shiori.shared.components.molecules.TakenState
import com.polyforms.shiori.features.friends.components.organisms.bookAddMenu
import com.polyforms.shiori.features.series.components.pages.takenAs
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.onClick
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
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
import androidx.compose.foundation.pager.PagerState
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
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
import com.polyforms.shiori.shared.components.atoms.HeroProminentButton
import com.polyforms.shiori.shared.components.atoms.OutlinedTag
import com.polyforms.shiori.shared.components.atoms.coverTagsAreEmpty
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
    data class Add(val status: CopiedStatus, val format: BookFormat) : RecommendationTake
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

/**
 * One page of the Home hero: a release, a discovery, the page that asks for a rating, or, last,
 * one thing the reader has not set up yet: Audible, Kindle or a first friend.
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

    /** Something to set up, after every other page. */
    data class Prompt(val prompt: HomePrompt) : HomeHeroItem {
        override val id: String get() = "prompt-${prompt.name.lowercase()}"
    }

    companion object {
        const val RELEASE_WINDOW = 6
        const val RECENT_WINDOW = 6

        /**
         * Releases of the week around today first, then the month's discoveries. A month with no
         * selection for want of a rated book closes on its page; one whose discoveries ran out
         * has none. The prompt comes last. A release out that the alert tapped told stays in the line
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
            return recommendations.map(::Recommendation) + lined.map(::Release) + discoveries.map(::Discovery) + done + listOfNotNull(prompt?.let(::Prompt))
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
    onSeeRelease: (HomeRelease) -> Unit,
    onUnseeRelease: (HomeRelease) -> Unit,
    /** The books read, to rate them, from the page that asks for a rating: "Autre livre" once the last one finished is offered there. */
    onRate: () -> Unit,
    /** The book finished last, rated straight from the page that asks for a rating: a tap on a star, not a trip to the shelf. */
    lastFinished: Book? = null,
    /** A star tapped on that page, through the same call as the book page's. */
    onRateBook: (Book, Double) -> Unit = { _, _ -> },
    /** A prompt's button: the connection or the invitation it asks for. */
    onPrompt: (HomePrompt) -> Unit = {},
    /** A prompt turned down from its closed eye. */
    onDismissPrompt: (HomePrompt) -> Unit = {},
    /** The eye pressed again: the prompt is asked again. */
    onUndismissPrompt: (HomePrompt) -> Unit = {},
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
    /** The closed eye on a recommendation: turned down, or taken back. */
    onDismissRecommendation: (ReceivedRecommendation, Boolean) -> Unit = { _, _ -> },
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
    // What the reader just took of each recommendation, and the ones just turned down: their
    // buttons say so until they leave the line. A choice taken back is kept as null, so the
    // server's "in the wish list" no longer shows.
    val takenRecommendations = remember { mutableStateMapOf<String, TakenState?>() }
    // The recommendations whose choice is on its way (a second tap waits), and how often each was
    // refused: the button shakes.
    val scope = rememberCoroutineScope()
    val workingRecommendations = remember { mutableStateMapOf<String, Boolean>() }
    val refusedRecommendations = remember { mutableStateMapOf<String, Int>() }
    val dismissedRecommendations = remember { mutableStateMapOf<String, Boolean>() }

    // What the reader made of a recommendation: the choice made here, or what the server knows —
    // held already, or on the wish list.
    fun taken(recommendation: ReceivedRecommendation): TakenState? = when {
        recommendation.id in takenRecommendations -> takenRecommendations[recommendation.id]
        recommendation.inLibrary -> TakenState.Owned
        recommendation.wished -> TakenState.Wished
        else -> null
    }
    // Only a choice made from here is taken back from here: the server's own "in the wish list"
    // names no wish to remove.
    fun canUndo(recommendation: ReceivedRecommendation) = takenRecommendations[recommendation.id] != null
    // A choice from the menu, or null to take the last one back: the button says it at once, once
    // the menu has folded, and the call goes out behind it without a ring; refused, it goes back
    // and shakes.
    fun take(recommendation: ReceivedRecommendation, choice: RecommendationTake?) {
        val id = recommendation.id
        if (workingRecommendations[id] == true) return
        workingRecommendations[id] = true
        val had = id in takenRecommendations
        val before = takenRecommendations[id]
        scope.launch {
            val accepted = async { onTakeRecommendation(recommendation, choice) }
            // Drawn while the menu folds back into the button, it went unseen.
            if (choice != null) delay(com.polyforms.shiori.shared.components.molecules.ADD_MENU_FOLD_MS)
            takenRecommendations[id] = choice?.taken
            if (!accepted.await()) {
                if (had) takenRecommendations[id] = before else takenRecommendations.remove(id)
                refusedRecommendations[id] = (refusedRecommendations[id] ?: 0) + 1
            }
            workingRecommendations.remove(id)
        }
    }
    // What the reader just made of each release from its "+ Ajouter", as for a recommendation: null
    // kept once taken back.
    val takenReleases = remember { mutableStateMapOf<String, TakenState?>() }
    val workingReleases = remember { mutableStateMapOf<String, Boolean>() }
    val refusedReleases = remember { mutableStateMapOf<String, Int>() }
    // The choice made here, or the edition it awaited already.
    fun taken(release: HomeRelease): TakenState? =
        if (release.id in takenReleases) takenReleases[release.id] else release.awaitedState
    // As a recommendation's: said once the menu folded, sent behind it without a ring; refused, the
    // button goes back and shakes.
    fun take(release: HomeRelease, choice: RecommendationTake?) {
        val id = release.id
        if (workingReleases[id] == true) return
        workingReleases[id] = true
        val had = id in takenReleases
        val before = takenReleases[id]
        scope.launch {
            val accepted = async { onTakeRelease(release, choice) }
            if (choice != null) delay(com.polyforms.shiori.shared.components.molecules.ADD_MENU_FOLD_MS)
            takenReleases[id] = choice?.taken
            if (!accepted.await()) {
                if (had) takenReleases[id] = before else takenReleases.remove(id)
                refusedReleases[id] = (refusedReleases[id] ?: 0) + 1
            }
            workingReleases.remove(id)
        }
    }
    // The eye, or the greyed "+ Ajouter": turned down, or taken back.
    fun turnDown(recommendation: ReceivedRecommendation, dismissed: Boolean) {
        if (dismissed) dismissedRecommendations[recommendation.id] = true else dismissedRecommendations.remove(recommendation.id)
        onDismissRecommendation(recommendation, dismissed)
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
    // A discovery turned down from the eye: black and white, cover and wash, as on its page.
    val turnedDown = (shown is HomeHeroItem.Discovery && choices.isTurnedDown(shown.suggestion)) ||
        (shown is HomeHeroItem.Recommendation && dismissedRecommendations[shown.recommendation.id] == true)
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
                            is HomeHeroItem.Release -> ReleaseTop(item.release, onOpenAuthor)
                            is HomeHeroItem.Discovery -> DiscoveryTop(
                                item.suggestion,
                                discoveryMonth,
                                isTurnedDown = choices.isTurnedDown(item.suggestion),
                            )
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
                            is HomeHeroItem.Prompt -> ClosingTop(item.prompt.mark, item.prompt.badge, item.prompt.title, item.prompt.pitch)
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
                                val done = taken(recommendation)
                                AddMenuButton(
                                    bookAddMenu(
                                        formats = recommendation.format.takenAs,
                                        owned = false,
                                        awaitable = recommendation.awaitableFormats,
                                        wished = false,
                                        onAdd = { status, format -> take(recommendation, RecommendationTake.Add(status, format)) },
                                        onWish = { format -> take(recommendation, RecommendationTake.Wish(format)) },
                                        onAwait = { format -> take(recommendation, RecommendationTake.AwaitEdition(format)) },
                                        wishable = recommendation.wishableFormats,
                                    ),
                                    size = AddMenuSize.PAGE,
                                    done = done,
                                    isTurnedDown = isDismissed,
                                    onReconsider = { turnDown(recommendation, false) },
                                    refusals = refusedRecommendations[recommendation.id] ?: 0,
                                    onUndo = if (canUndo(recommendation)) ({ take(recommendation, null) }) else null,
                                )
                                val locked = done != null && !isDismissed
                                NotInterestedToggle(
                                    isOn = isDismissed,
                                    modifier = Modifier.graphicsLayer { alpha = if (locked) 0.45f else 1f },
                                    size = AddMenuSize.PAGE,
                                ) { dismissed -> if (!locked) turnDown(recommendation, dismissed) }
                                // The row keeps to the left edge, as on every book page.
                                Spacer(Modifier.weight(1f))
                            }
                            is HomeHeroItem.Release -> {
                                val release = item.release
                                val done = taken(release)
                                ReleaseButtons(
                                    release,
                                    done = done,
                                    isSeen = seen[release.id] == true,
                                    refusals = refusedReleases[release.id] ?: 0,
                                    onOpen = { onOpenRelease(release) },
                                    // A choice made here is taken back from here, and so is an edition
                                    // awaited before: its capsule offers to stop awaiting it.
                                    onUndo = if (done != null) ({ take(release, null) }) else null,
                                    onTake = { take(release, it) },
                                    onSee = { hide ->
                                        if (hide) {
                                            seen[release.id] = true
                                            onSeeRelease(release)
                                        } else {
                                            seen.remove(release.id)
                                            onUnseeRelease(release)
                                        }
                                    },
                                    // The row keeps to the left edge, as the discovery's does.
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            is HomeHeroItem.Discovery -> {
                                // "Découvrir" at its own width, white, the row to the left as on a friend's
                                // recommendation; "+ Ajouter" in words on glass where the row holds it, the
                                // round "+" where it does not (a narrow phone, a larger text size).
                                val density = LocalDensity.current
                                val roomy = with(density) { LocalWindowInfo.current.containerSize.width.toDp() } >= 390.dp && density.fontScale <= 1.15f
                                ActionButton({ onOpen(item.suggestion) }, size = ActionSize.LARGE) { ActionLabel(L("Découvrir"), "sparkles", ActionSize.LARGE.side) }
                                DiscoveryButtons(item.suggestion, choices, onChoice, look = if (roomy) DiscoveryAddLook.HERO else DiscoveryAddLook.ROUND)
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
                                HeroButton(item.prompt.action, null) { onPrompt(item.prompt) }
                                // Turned down, the eye fills white; pressed again, the prompt comes
                                // back. It leaves the line once the reader leaves the page.
                                ActionToggle(
                                    isOn = dismissedPrompts[item.prompt] == true,
                                    symbol = "eye.slash",
                                    turnOnLabel = L("Pas intéressé"),
                                    turnOffLabel = L("Plus intéressé"),
                                    gesture = IconGesture.BLINK,
                                ) { dismissed ->
                                    if (dismissed) {
                                        dismissedPrompts[item.prompt] = true
                                        onDismissPrompt(item.prompt)
                                    } else {
                                        dismissedPrompts.remove(item.prompt)
                                        onUndismissPrompt(item.prompt)
                                    }
                                }
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }
        if (items.size > 1) {
            HeroPagerDots(items.size, pager, Modifier.align(Alignment.BottomCenter).padding(bottom = bottomPadding))
        }
    }

}
}

/** Own recompose scope so the dots' spring animation never recomposes the carousel above. */
@Composable
private fun HeroPagerDots(count: Int, pager: PagerState, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        repeat(count) { page ->
            val on = page == pager.currentPage
            val width by animateDpAsState(if (on) 22.dp else 7.dp, Motion.snappy(), label = "dot")
            Box(Modifier.size(width, dotsHeight).background(pageInk(if (on) 0.95f else 0.4f), CircleShape))
        }
    }
}

/**
 * "Voir la sortie", white, then "+ Ajouter" on glass with the menu every book the reader does not
 * hold opens, then the closed eye alone, which takes the release out of the line; all three to the
 * left. "+ Ajouter" in words where the row holds it, the round "+" where it does not.
 */
@Composable
private fun ReleaseButtons(
    release: HomeRelease,
    done: TakenState?,
    isSeen: Boolean,
    refusals: Int,
    onOpen: () -> Unit,
    onUndo: (() -> Unit)?,
    onTake: (RecommendationTake) -> Unit,
    onSee: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    @Composable
    fun Buttons(isRound: Boolean) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            HeroButton(L("Voir la sortie"), "calendar", onClick = onOpen)
            AddMenuButton(
                bookAddMenu(
                    formats = release.takenFormats,
                    owned = false,
                    awaitable = emptyList(),
                    wished = false,
                    onAdd = { status, format -> onTake(RecommendationTake.Add(status, format)) },
                    onWish = { format -> onTake(RecommendationTake.Wish(format)) },
                    onAwait = { format -> onTake(RecommendationTake.AwaitEdition(format)) },
                ),
                Modifier.testTag("home-release-add"),
                size = AddMenuSize.PAGE,
                isRound = isRound,
                isGlass = true,
                saysDoneByIcon = isRound,
                done = done,
                isDisabled = done == null && release.draft == null,
                refusals = refusals,
                onUndo = onUndo,
            )
            // Pressed, it fills white and stays until the reader leaves the page; pressed again, the
            // release comes back.
            ActionToggle(
                isOn = isSeen,
                symbol = "eye.slash",
                turnOnLabel = L("Ne plus afficher"),
                turnOffLabel = L("Afficher à nouveau"),
                modifier = Modifier.testTag("home-release-seen"),
                size = AddMenuSize.PAGE.height,
                gesture = IconGesture.BLINK,
            ) { onSee(it) }
        }
    }
    FitsOrElse(
        // The row at its full width, never drawn: a fresh one per state, so nothing in it ever plays.
        probe = { androidx.compose.runtime.key(done, isSeen) { Buttons(isRound = false) } },
        modifier = modifier,
    ) { fits -> Buttons(isRound = !fits) }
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
private fun ReleaseTop(release: HomeRelease, onOpenAuthor: (AuthorDestination) -> Unit) {
    val tile = releaseTile(release)
    val date = release.date
    val countdown = date?.takeIf { it.length == 10 && (HomeHeroItem.daysFromToday(it) ?: 0) > 0 }?.let { ReleaseDateText.countdown(it) }
    // An author whose page is known gets a line of their own, with its chevron; the tome then goes
    // under it. The tome said again under a title that carries it ("Frieren, tome 15") says nothing.
    val author = release.authorPage
    val volume = tile.series?.takeUnless { tile.title.contains(it.name, ignoreCase = true) }?.volume?.let { L("Tome %lld", it) }
    val meta = listOfNotNull(if (author == null) tile.authorLine else null, volume).filter { it.isNotEmpty() }.joinToString(" · ")
    val leafDate = date?.takeIf { it.length == 10 && ReleaseDateText.isUpcoming(it) }
    Box {
        // The series named again under a title that already carries it ("Frieren, tome 15") says nothing.
        val reason = tile.series?.name?.takeUnless { tile.title.contains(it, ignoreCase = true) }
        PageTop(tile, date?.let { HomeHeroItem.releaseBadge(it) } ?: L("Bientôt"), tile.title, meta, reason, countdown, leafDate != null, author = author, onOpenAuthor = onOpenAuthor)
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
        BookCover(recommendation.cover, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)).saturation { saturation.value }, showsFormatBadge = false, isBound = true)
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
private fun DiscoveryTop(suggestion: Suggestion, month: String, isTurnedDown: Boolean) {
    PageTop(suggestion.tile, if (suggestion.chartKey != null) com.polyforms.shiori.features.news.components.pages.popularTitle() else MonthlyDiscoveries.badge(month), suggestion.title, suggestion.authors.joinToString(", "), null, null, false, isTurnedDown, whyChosen = suggestion.takeIf { it.chartKey == null })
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
) {
    // Turned down from the eye: black and white, as on its page.
    val saturation = animateFloatAsState(if (isTurnedDown) 0f else 1f, tween(600), label = "coverTurnedDown")
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        BookCover(cover, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)).saturation { saturation.value }, showsFormatBadge = false, isBound = true)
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
        BookCover(book, coverWidth, Modifier.shadow(18.dp, RoundedCornerShape(3.dp)), showsFormatBadge = false, isBound = true)
        Column(Modifier.weight(1f)) {
            Badge(MonthlyDiscoveries.title(month))
            Text(book.title, style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold), color = heroInk(), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
            if (meta.isNotEmpty()) {
                Text(meta, style = Shiori.type.subheadline, color = heroInk(0.85f), maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 5.dp))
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
private fun ClosingTop(mark: StackMark, badge: String, title: String, line: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.Top) {
        DoneStack(mark, Modifier.size(coverWidth, coverHeight))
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
fun DoneStack(symbol: String, modifier: Modifier = Modifier, scale: Float = 0.84f, coverSize: Pair<Dp, Dp> = 130.dp to 192.dp) =
    DoneStack(StackMark.Symbol(symbol), modifier, scale, coverSize)

/** Three blank covers fanned out, a symbol or a logo on the front one. */
@Composable
fun DoneStack(mark: StackMark, modifier: Modifier = Modifier, scale: Float = 0.84f, coverSize: Pair<Dp, Dp> = 130.dp to 192.dp) {
    val shape = RoundedCornerShape(10.dp)
    @Composable
    fun Blank(modifier: Modifier) {
        Box(
            modifier.size(coverSize.first * scale, coverSize.second * scale)
                .background(Brush.linearGradient(listOf(pageInk(0.2f), pageInk(0.06f))), shape)
                .border(1.dp, pageInk(0.24f), shape),
        )
    }
    Box(modifier, contentAlignment = Alignment.Center) {
        Blank(Modifier.offset(x = (-14).dp * scale, y = 4.dp * scale).rotate(-7f))
        Blank(Modifier.offset(x = 14.dp * scale, y = 6.dp * scale).rotate(6f))
        Box(contentAlignment = Alignment.Center) {
            // No elevation: Android draws it from the outline, whole, through the glassy fill,
            // where SwiftUI's shadow of a cover this clear barely shows.
            Blank(Modifier)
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
        items = HomePrompt.entries.map(HomeHeroItem::Prompt),
        onOpenRelease = {},
        onOpen = {},
        onChoice = { _, _ -> true },
        choices = androidx.compose.runtime.remember { com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices() },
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
        onSeeRelease = {},
        onUnseeRelease = {},
        onRate = {},
        backdropCover = null,
        discoveryMonth = DebugFixtures.discoveries.month,
    )
}

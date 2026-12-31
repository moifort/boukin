package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.geometry.Offset
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.DisposableEffect
import androidx.compose.foundation.gestures.detectTapGestures
import android.os.SystemClock
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import com.polyforms.shiori.features.library.components.organisms.MosaicRating
import com.polyforms.shiori.shared.components.CoverGridSize
import com.polyforms.shiori.shared.components.LocalCoverGridSize
import com.polyforms.shiori.shared.components.styles.reduceMotion
import kotlin.math.ceil
import kotlin.math.roundToInt
import kotlinx.coroutines.launch
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.components.styles.ActionButton
import com.polyforms.shiori.shared.components.styles.ActionFill
import com.polyforms.shiori.shared.components.styles.Symbol
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.HomeFixtures
import com.polyforms.shiori.features.home.ReadingYear
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.LocalCoverMaxPixelSize
import com.polyforms.shiori.shared.components.organisms.BookCover
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.plainClickable
import com.polyforms.shiori.shared.grouped

/** The grid's measures, shared with its placeholder. */
object ReadingYearsLayout {
    const val COLUMNS = 9
    val spacing = 4.dp

    /** The covers of a year drawn on its first frame, before the page knows where it stands: five rows. */
    const val FIRST_COVERS = COLUMNS * 5

    /** About the covers a page of years holds before « Voir plus ». */
    const val COVERS_PER_PAGE = 80

    /**
     * How many of `years` the first `pages` pages hold: a year joins a page while the covers before
     * it stay under [COVERS_PER_PAGE], whole even when it runs past them.
     */
    fun shownCount(years: List<ReadingYear>, pages: Int, firstYears: Int? = null): Int {
        if (firstYears != null) return if (pages > 1) years.size else minOf(firstYears, years.size)
        var page = 1
        var covers = 0
        years.forEachIndexed { index, year ->
            if (covers >= COVERS_PER_PAGE) {
                page += 1
                covers = 0
                if (page > pages) return index
            }
            covers += year.books.size
        }
        return years.size
    }

    /**
     * Whether the page must scroll back to a year's header as it is toggled: a later year, drawn
     * above, folds and pulls everything up, or the header is already off the screen.
     */
    fun needsReveal(toggling: Int, enlarged: Int?, headerOnScreen: Boolean): Boolean =
        !headerOnScreen || (enlarged != null && enlarged > toggling)

    /** Whether a tap at `now` was aimed: not the second of a double tap, on a year that just changed size. */
    fun isTap(now: Long, lastChange: Long): Boolean = now - lastChange > 350

    /** The height of `count` covers of `tile`, `columns` to a row. */
    fun gridHeight(count: Int, columns: Int, tile: Float, gap: Float): Float {
        val rows = (count + columns - 1) / columns
        return if (rows == 0) 0f else rows * tile * 1.5f + (rows - 1) * gap
    }

    /**
     * How many covers of a year `room` pixels under its first one hold, whole rows: a year can hold
     * hundreds, and only those the page came near are drawn and loaded. None before the width is
     * known: tiles of no size would all fit.
     */
    fun coversReached(room: Float, columns: Int, tile: Float, gap: Float): Int =
        if (room <= 0f || tile <= 0f) 0 else ceil(room / (tile * 1.5f + gap)).toInt() * columns
}

/** What the status bar and the page's floating buttons cover at the top. */
private val BarsHeight = 110.dp

/** The figure's column beside the covers, and the gap between them. */
private val FigureWidth = 60.dp
private val FigureGap = 12.dp

/** A year enlarged or folded, and the page that follows it: the same spring, so neither runs ahead. */
private val enlargeSpring = spring(dampingRatio = 0.92f, stiffness = 160f, visibilityThreshold = 0.0005f)

/**
 * Every year read as the covers of its books, nine to a row, the latest year first: the figure
 * beside it, the covers drawing how big it was. The years past stand a little dimmer than the
 * running one.
 *
 * Each year shows all its books; the years are added, the latest first, while the covers already
 * shown stay under eighty: the year that starts below the line is shown whole, past it if need be.
 * « Voir plus » adds the next years by the same measure.
 *
 * A tap anywhere on a year enlarges its covers in place, as many to a row as in « Livres »
 * ([CoverGridSize]), across the width with their heart or stars: too small to aim at before, they open their book only then. Its figure folds them
 * back, and so does a tap outside the year ([foldsEnlargedYearOnTap]). One year at a time.
 *
 * Plain thumbnails, decoded at the size they are drawn, each drawn once the page comes near it: a
 * year of hundreds costs what the screen shows of it.
 */
@Composable
fun ReadingYearsGrid(
    years: List<ReadingYear>,
    currentYear: Int,
    modifier: Modifier = Modifier,
    /** Optional initial year limit. « Voir plus » then reveals all remaining years. */
    firstYears: Int? = null,
    /** The page's scroll, brought back to a year whose header would leave the screen as it is enlarged or folded. */
    scroll: ScrollState? = null,
    /** The taps on the page around the years, which fold the one enlarged. */
    pageTaps: EnlargedYearPageTaps? = null,
    /** The previews': the year enlarged on the first frame. */
    shownEnlarged: Int? = null,
    onOpen: (Book) -> Unit,
) {
    var enlarged by rememberSaveable { mutableStateOf(shownEnlarged) }
    val headers = remember { mutableMapOf<Int, LayoutCoordinates>() }
    val scope = rememberCoroutineScope()
    val still = reduceMotion()
    val bars = with(LocalDensity.current) { BarsHeight.toPx() }
    // When a year last changed size.
    var lastChange by remember { mutableLongStateOf(0L) }

    // A double tap lands its second on the year just enlarged, which would open a book nobody aimed
    // at, or fold the year back.
    fun isTap() = ReadingYearsLayout.isTap(SystemClock.uptimeMillis(), lastChange)

    /**
     * Enlarges `year` or folds it back; the one enlarged before folds. The page follows when the
     * year's header would leave the screen: the covers above it folding, or its own from far down.
     */
    fun toggle(year: Int, follows: Boolean = true) {
        lastChange = SystemClock.uptimeMillis()
        val header = headers[year]?.takeIf { it.isAttached }
        val page = header?.findRootCoordinates()?.size?.height?.toFloat() ?: 0f
        val top = header?.positionInRoot()?.y ?: 0f
        val onScreen = header == null || (top >= bars && top + header.size.height <= page)
        val reveals = follows && ReadingYearsLayout.needsReveal(year, enlarged, onScreen)
        enlarged = if (enlarged == year) null else year
        if (!reveals || scroll == null || header == null) return
        val target = (page - header.size.height) * 0.18f
        fun gap(wanted: Float) = headers[year]?.takeIf { it.isAttached }?.let { it.positionInRoot().y - wanted } ?: 0f
        scope.launch {
            // Each frame puts the header where it should be by now, whatever the covers above it became.
            scroll.scroll {
                if (!still) animate(0f, 1f, animationSpec = enlargeSpring) { done, _ -> scrollBy(gap(top + (target - top) * done)) }
                repeat(2) {
                    withFrameNanos {}
                    scrollBy(gap(target))
                }
            }
        }
    }

    fun foldEnlarged(follows: Boolean = true) {
        enlarged?.let { if (isTap()) toggle(it, follows) }
    }
    val fold by rememberUpdatedState { follows: Boolean -> foldEnlarged(follows) }
    if (pageTaps != null) DisposableEffect(pageTaps) {
        val answer: (Boolean) -> Unit = { fold(it) }
        pageTaps.onTapOutside = answer
        onDispose { if (pageTaps.onTapOutside === answer) pageTaps.onTapOutside = null }
    }

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .onGloballyPositioned { pageTaps?.years = it }
            // Between two years, or beside « Voir plus ».
            .pointerInput(Unit) { detectTapGestures { fold(true) } },
    ) {
        val width = maxWidth
        var pages by rememberSaveable { mutableIntStateOf(1) }
        val shown = ReadingYearsLayout.shownCount(years, pages, firstYears)
        // The years « Voir plus » adds rise into place; those the page opened on are there.
        val opened = remember { shown }
        val rise = with(LocalDensity.current) { 12.dp.roundToPx() }
        Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
            years.take(shown).forEachIndexed { index, year ->
                key(year.year) {
                    val visible = remember { MutableTransitionState(still || index < opened).apply { targetState = true } }
                    AnimatedVisibility(visible, enter = fadeIn() + slideInVertically { rise }, exit = ExitTransition.None) {
                        YearRow(
                            year,
                            isCurrent = year.year == currentYear,
                            isEnlarged = enlarged == year.year,
                            width = width,
                            still = still,
                            onHeader = { headers[year.year] = it },
                            onToggle = { if (isTap()) toggle(year.year) },
                            onOpen = { if (isTap()) onOpen(it) },
                        )
                    }
                }
            }
            if (shown < years.size) {
                ActionButton({ pages += 1 }, Modifier.padding(start = 72.dp).offset(y = (-8).dp), fill = ActionFill.GLASS, height = 32.dp) {
                    Text(L("Voir plus"), style = Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = LocalContentColor.current, maxLines = 1)
                    Icon(Symbol("chevron.down"), null, Modifier.size(11.dp).graphicsLayer { alpha = 0.7f }, tint = LocalContentColor.current)
                }
            }
        }
    }
}

/** The taps on a page showing [ReadingYearsGrid], heard beside its buttons, which fold the year enlarged when they fall outside the years. */
class EnlargedYearPageTaps {
    internal var years: LayoutCoordinates? = null
    internal var page: LayoutCoordinates? = null

    /** Told whether the page follows the year folded: not when tapped above the years, where nothing on the screen moves. */
    internal var onTapOutside: ((follows: Boolean) -> Unit)? = null

    internal fun tapped(at: Offset) {
        val years = years?.takeIf { it.isAttached } ?: return
        val page = page?.takeIf { it.isAttached } ?: return
        val y = page.localToRoot(at).y
        val top = years.positionInRoot().y
        val bottom = top + years.size.height
        // The years answer the taps on themselves.
        if (y < top || y > bottom) onTapOutside?.invoke(y > bottom)
    }
}

/** Set on a page's scroll: a tap anywhere on it reaches the years in it, beside the buttons' own, never in their place. */
fun Modifier.foldsEnlargedYearOnTap(taps: EnlargedYearPageTaps): Modifier = this
    .onGloballyPositioned { taps.page = it }
    .pointerInput(taps) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            var isTap = true
            do {
                val event = awaitPointerEvent(PointerEventPass.Initial)
                val change = event.changes.firstOrNull { it.id == down.id }
                if (event.changes.size > 1 || change == null) isTap = false
                if (change != null) {
                    val moved = (change.position - down.position).getDistance() > viewConfiguration.touchSlop
                    val held = change.uptimeMillis - down.uptimeMillis > viewConfiguration.longPressTimeoutMillis
                    if (moved || held) isTap = false
                }
            } while (event.changes.any { it.pressed })
            if (isTap) taps.tapped(down.position)
        }
    }

private fun between(from: Float, to: Float, done: Float): Float = from + (to - from) * done

/**
 * A year: its figure beside its covers, or over them once they take the width. Each cover is laid
 * out once, at the size it goes to, and only drawn between its two places on the way there.
 */
@Composable
private fun YearRow(
    year: ReadingYear,
    isCurrent: Boolean,
    isEnlarged: Boolean,
    width: Dp,
    still: Boolean,
    onHeader: (LayoutCoordinates) -> Unit,
    onToggle: () -> Unit,
    onOpen: (Book) -> Unit,
) {
    fun tileOf(columns: Int, room: Dp) = maxOf(0.dp, (room - ReadingYearsLayout.spacing * (columns - 1)) / columns)
    val foldedTile = tileOf(ReadingYearsLayout.COLUMNS, width - FigureWidth - FigureGap)
    val enlargedColumns = LocalCoverGridSize.current.columns
    val enlargedTile = tileOf(enlargedColumns, width)
    val tile = if (isEnlarged) enlargedTile else foldedTile
    val shape = RoundedCornerShape(if (isEnlarged) 4.dp else 2.dp)
    val opening = animateFloatAsState(if (isEnlarged) 1f else 0f, if (still) snap() else enlargeSpring, label = "enlarged")
    val latestEnlarged by rememberUpdatedState(isEnlarged)
    val latestToggle by rememberUpdatedState(onToggle)
    val density = LocalDensity.current
    // The covers the page came near so far: they stay once drawn, so a year folded back has them.
    var reached by remember { mutableIntStateOf(ReadingYearsLayout.FIRST_COVERS) }
    fun reach(row: LayoutCoordinates) = with(density) {
        // Half a screen ahead of the scroll.
        val room = row.findRootCoordinates().size.height * 1.5f - row.positionInRoot().y
        val columns = if (isEnlarged) enlargedColumns else ReadingYearsLayout.COLUMNS
        reached = maxOf(reached, ReadingYearsLayout.coversReached(room, columns, tile.toPx(), ReadingYearsLayout.spacing.toPx()))
    }
    Layout(
        contents = listOf(
            { YearHeader(year, isCurrent, isEnlarged, width, onHeader, onToggle) },
            {
                // Small thumbnails while folded; enlarged, the size they are drawn at.
                CompositionLocalProvider(LocalCoverMaxPixelSize provides if (isEnlarged) null else 120) {
                    year.books.take(reached).forEach { book ->
                        key(book.id) {
                            // Folded, a tap on a cover is a tap on its year, whose figure is the button TalkBack reads.
                            val tapped = if (isEnlarged) Modifier.plainClickable { onOpen(book) }.semantics { contentDescription = book.title } else Modifier.clearAndSetSemantics {}
                            // As wide as its cover: the foot fills the width it is given, here the whole year's.
                            Box(Modifier.width(tile).clip(shape).then(tapped)) {
                                BookCover(book, tile, showsAudioTag = false, cornerRadius = if (isEnlarged) 4.dp else 2.dp)
                                if (isEnlarged) MosaicRating(book, Modifier.align(Alignment.BottomCenter).graphicsLayer { alpha = opening.value })
                            }
                        }
                    }
                }
            },
        ),
        // The figure is the year's button; this widens it to the covers. Enlarged, a tap beside its covers does nothing.
        modifier = Modifier.fillMaxWidth().onGloballyPositioned(::reach).pointerInput(Unit) { detectTapGestures { if (!latestEnlarged) latestToggle() } },
    ) { (headers, covers), constraints ->
        val free = constraints.copy(minWidth = 0, minHeight = 0)
        val header = headers.first().measure(free)
        val placed = covers.map { it.measure(free) }
        val done = opening.value.coerceIn(0f, 1f)
        val gap = ReadingYearsLayout.spacing.toPx()
        val folded = foldedTile.toPx()
        val large = enlargedTile.toPx()
        val left = (FigureWidth + FigureGap).toPx()
        val underHeader = header.height + 12.dp.toPx()
        val foldedHeight = ReadingYearsLayout.gridHeight(year.books.size, ReadingYearsLayout.COLUMNS, folded, gap)
        val largeHeight = underHeader + ReadingYearsLayout.gridHeight(year.books.size, enlargedColumns, large, gap)
        val covering = between(foldedHeight, largeHeight, done)
        val height = maxOf(covering + between(0f, 10.dp.toPx(), done), header.height.toFloat())
        layout(constraints.maxWidth, height.roundToInt()) {
            val dimmed = if (isCurrent) 1f else between(0.8f, 1f, done)
            header.placeRelative(0, 0)
            placed.forEachIndexed { index, cover ->
                val fromX = left + (index % ReadingYearsLayout.COLUMNS) * (folded + gap)
                val fromY = (index / ReadingYearsLayout.COLUMNS) * (folded * 1.5f + gap)
                val toX = (index % enlargedColumns) * (large + gap)
                val toY = underHeader + (index / enlargedColumns) * (large * 1.5f + gap)
                val size = if (cover.width == 0) 1f else between(folded, large, done) / cover.width
                cover.placeRelativeWithLayer(between(fromX, toX, done).roundToInt(), between(fromY, toY, done).roundToInt()) {
                    transformOrigin = TransformOrigin(0f, 0f)
                    scaleX = size
                    scaleY = size
                    alpha = dimmed
                }
            }
        }
    }
}

/** The year's figure, which enlarges its covers in place and folds them. */
@Composable
private fun YearHeader(
    year: ReadingYear,
    isCurrent: Boolean,
    isEnlarged: Boolean,
    width: Dp,
    onPlaced: (LayoutCoordinates) -> Unit,
    onToggle: () -> Unit,
) {
    val turn by animateFloatAsState(if (isEnlarged) 180f else 0f, label = "chevron")
    val density = LocalDensity.current
    // Beside the covers the figure has 60 points, whatever the text size.
    val fitted = if (isEnlarged) density else Density(density.density, minOf(density.fontScale, 1.35f))
    val figure: @Composable () -> Unit = {
        Text(
            year.count.grouped(),
            style = (if (isCurrent || isEnlarged) Shiori.type.title else Shiori.type.title2).copy(fontWeight = FontWeight.Black, fontFeatureSettings = "tnum"),
            color = Color.White,
            maxLines = 1,
        )
    }
    val name: @Composable (Modifier) -> Unit = { modifier ->
        Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                year.year.toString(),
                style = (if (isEnlarged) Shiori.type.subheadline else Shiori.type.caption).copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.5.sp),
                color = Color.White.copy(alpha = 0.7f),
                maxLines = 1,
            )
            Icon(Symbol("chevron.down"), null, Modifier.size(10.dp).graphicsLayer { rotationZ = turn }, tint = Color.White.copy(alpha = 0.7f))
        }
    }
    CompositionLocalProvider(LocalDensity provides fitted) {
        Box(
            Modifier
                .width(if (isEnlarged) width else FigureWidth)
                .onGloballyPositioned(onPlaced)
                .plainClickable(
                    onClickLabel = if (isEnlarged) L("Réduit les couvertures de l’année") else L("Agrandit les couvertures de l’année"),
                    onClick = onToggle,
                )
                .testTag("statistics-year-${year.year}")
                .semantics(mergeDescendants = true) {},
        ) {
            if (isEnlarged) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.alignByBaseline()) { figure() }
                    name(Modifier.alignByBaseline())
                }
            } else {
                Column {
                    figure()
                    name(Modifier)
                }
            }
        }
    }
}

@Composable
private fun YearFigure(count: Int, year: Int, isCurrent: Boolean, modifier: Modifier = Modifier, faded: Boolean = false) {
    Column(modifier) {
        Text(
            count.grouped(),
            style = (if (isCurrent) Shiori.type.title else Shiori.type.title2).copy(fontWeight = FontWeight.Black),
            color = Color.White.copy(alpha = if (faded) 0.35f else 1f),
        )
        Text(
            year.toString(),
            style = Shiori.type.caption.copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.5.sp),
            color = Color.White.copy(alpha = 0.7f),
        )
    }
}

/** The section's place for a reader who has finished nothing yet: the year's row of empty covers, and what will fill it. */
@Composable
fun ReadingYearsPlaceholder(currentYear: Int, modifier: Modifier = Modifier) {
    Row(modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        YearFigure(0, currentYear, isCurrent = true, modifier = Modifier.width(60.dp), faded = true)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(ReadingYearsLayout.spacing)) {
                repeat(ReadingYearsLayout.COLUMNS) {
                    Box(
                        Modifier.weight(1f).aspectRatio(2f / 3f).background(Color.White.copy(alpha = 0.08f), RoundedCornerShape(2.dp)),
                    )
                }
            }
            Text(L("Chaque livre terminé y pose sa couverture."), style = Shiori.type.footnote, color = Color.White.copy(alpha = 0.6f))
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun ReadingYearsGridPreview() = PreviewSurface(dark = true) {
    Column(Modifier.background(Color.Black).padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        ReadingYearsGrid(HomeFixtures.readingYears, 2026) {}
        ReadingYearsPlaceholder(2026)
    }
}

@Preview(showBackground = true)
@Composable
private fun ReadingYearsGridEnlargedPreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black).padding(20.dp)) {
        ReadingYearsGrid(HomeFixtures.readingYears, 2026, shownEnlarged = 2025) {}
    }
}

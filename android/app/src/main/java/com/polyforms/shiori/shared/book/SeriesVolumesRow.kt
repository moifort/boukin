package com.polyforms.shiori.shared.book

import com.polyforms.shiori.shared.DiscoveredVolume
import androidx.compose.ui.graphics.graphicsLayer

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import com.polyforms.shiori.shared.components.styles.reduceMotion
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.SeriesStripItem
import com.polyforms.shiori.shared.components.molecules.RowHeader
import com.polyforms.shiori.shared.components.molecules.RowHeaderStyle
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.plainClickable

/** A book's saga under its facts: the volumes as posters, the open one ringed, centred. */
@Composable
fun SeriesVolumesRow(
    name: String,
    volumes: List<SeriesStripItem>,
    currentId: String,
    onOpenSeries: () -> Unit,
    onOpenVolume: (Book) -> Unit,
    /** The page of a volume the reader lacks; null where the row has none, a lacking cover then opening the saga. */
    onOpenLacking: ((DiscoveredVolume) -> Unit)? = null,
    /**
     * The saga's catalogue is being built: a few covers wait after the volumes already known, so the
     * row says more is on its way rather than looking complete. The volumes take their place as they arrive.
     */
    isCataloguing: Boolean = false,
) {
    val state = rememberLazyListState()
    LaunchedEffect(volumes.map { it.id }) {
        val index = volumes.indexOfFirst { it.id == currentId }
        if (index > 0) state.scrollToItem(maxOf(0, index - 1))
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RowHeader(name, style = RowHeaderStyle.INLINE, action = onOpenSeries)
        LazyRow(
            state = state,
            horizontalArrangement = Arrangement.spacedBy(13.dp),
            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp),
            modifier = Modifier.padding(horizontal = (-6).dp.coerceAtLeast(0.dp)),
        ) {
            items(volumes, key = { it.id }) { item ->
                when (item) {
                    is SeriesStripItem.Owned -> {
                        val volume = item.book
                        val current = volume.id == currentId
                        Box(
                            Modifier
                                .plainClickable { if (!current) onOpenVolume(volume) }
                                .then(
                                    if (current) Modifier.border(2.dp, Shiori.colors.label, RoundedCornerShape(11.dp)).padding(4.dp)
                                    else Modifier.padding(4.dp),
                                ),
                        ) {
                            PosterCover(volume, caption(volume), showsEditionTags = false)
                        }
                    }
                    is SeriesStripItem.Missing -> {
                        val caption = item.number?.let { L("Tome %lld", it) } ?: item.title
                        // An announced volume shows its day, or "Annoncé" before it has one.
                        val day = if (item.forthcoming) item.date?.let(ReleaseDateText::short) ?: L("Annoncé") else null
                        // Its own page when the row has one to give and it has a number to be filed
                        // at, as a cover always opens its book; else the saga's screen.
                        val number = item.number
                        val open: () -> Unit = if (number != null && onOpenLacking != null) {
                            { onOpenLacking(DiscoveredVolume(number, item.title, item.date, null, item.coverURL, isOut = !item.forthcoming)) }
                        } else {
                            onOpenSeries
                        }
                        Box(Modifier.plainClickable(onClick = open).padding(4.dp)) {
                            PosterCover(
                                Book(id = item.id, title = item.title, authors = emptyList(), coverURL = item.coverURL, status = ReadingStatus.TO_READ),
                                day ?: caption,
                                Modifier.graphicsLayer { alpha = if (day == null) 0.45f else 1f },
                                showsEditionTags = false,
                                dimming = if (day == null) 0.12 else 0.5,
                            )
                        }
                    }
                }
            }
            if (isCataloguing) {
                items(WAITING_COUNT, key = { "waiting-$it" }) { index ->
                    Box(Modifier.padding(4.dp)) { WaitingCover(delayMillis = index * 200, isAnnounced = index == 0) }
                }
            }
        }
    }
}

/** How many covers wait while the catalogue is built: enough to run past the screen's edge. */
private const val WAITING_COUNT = 3

/**
 * A volume not known yet, while the saga's catalogue is built: a cover's shape, dimmed as a lacking
 * volume, its line a blank bar, breathing slowly.
 */
@Composable
private fun WaitingCover(delayMillis: Int, isAnnounced: Boolean) {
    val still = reduceMotion()
    val breath = rememberInfiniteTransition(label = "waiting-cover")
    val alpha by breath.animateFloat(
        initialValue = 1f,
        targetValue = if (still) 1f else 0.5f,
        animationSpec = infiniteRepeatable(
            tween(800, easing = FastOutSlowInEasing),
            RepeatMode.Reverse,
            initialStartOffset = StartOffset(delayMillis),
        ),
        label = "waiting-cover-alpha",
    )
    val shape = RoundedCornerShape(8.dp)
    Box(
        Modifier
            .size(102.dp, 153.dp)
            .graphicsLayer { this.alpha = alpha }
            .clip(shape)
            .background(Shiori.colors.secondaryLabel.copy(alpha = 0.22f))
            .border(1.dp, Color.White.copy(alpha = 0.18f), shape)
            .then(
                if (isAnnounced) Modifier.clearAndSetSemantics { contentDescription = L("Tomes de la série en chargement") }
                else Modifier.clearAndSetSemantics {},
            ),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Box(
            Modifier
                .padding(bottom = 11.dp)
                .size(46.dp, 10.dp)
                .clip(RoundedCornerShape(50))
                .background(Shiori.colors.secondaryLabel.copy(alpha = 0.35f)),
        )
    }
}

/** "Tome 3", or the kind of an annex, or the title of a book outside the numbering. */
private fun caption(volume: Book): String {
    val series = volume.series ?: return volume.title
    val number = series.volume ?: return series.kind.label
    return L("Tome %lld", number)
}

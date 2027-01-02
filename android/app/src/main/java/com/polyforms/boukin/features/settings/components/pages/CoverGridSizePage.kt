package com.polyforms.boukin.features.settings.components.pages

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.library.components.organisms.MosaicRating
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.CoverGridSize
import com.polyforms.boukin.shared.components.LocalCoverGridSize
import com.polyforms.boukin.shared.components.organisms.BookCover
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.reduceMotion
import com.polyforms.boukin.shared.platform.pageEndRoom
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

/** Enough covers to fill the preview at the smallest size. */
const val GRID_PREVIEW_COUNT = 63

/**
 * « Taille des grilles »: the reader's own covers as a grid draws them, and under them the slider
 * that sizes every grid of covers, a notch per size. The screen's bar draws the title.
 */
@Composable
fun CoverGridSizePage(
    size: CoverGridSize,
    /** The reader's latest books; empty while they load or on an empty shelf, where blank covers stand in. */
    books: List<Book>,
    onSelect: (CoverGridSize) -> Unit,
) {
    val colors = Boukin.colors
    Column(
        Modifier.fillMaxSize().statusBarsPadding().padding(start = 16.dp, end = 16.dp, top = 76.dp, bottom = pageEndRoom()),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        GridPreview(size, books, Modifier.weight(1f))
        Column(
            Modifier.fillMaxWidth().background(colors.secondaryGroupedBackground, RoundedCornerShape(26.dp)).padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // The slider says it.
            Text(size.label, style = Boukin.type.headline, color = colors.label, modifier = Modifier.clearAndSetSemantics {})
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Icon(Symbol("square.grid.4x3.fill"), null, Modifier.size(16.dp), tint = colors.secondaryLabel)
                SizeSlider(size, Modifier.weight(1f), onSelect)
                Icon(Symbol("square.grid.2x2.fill"), null, Modifier.size(24.dp), tint = colors.secondaryLabel)
            }
        }
    }
}

/** A notch per size, drawn as an iOS slider: a thin track, a white thumb. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SizeSlider(size: CoverGridSize, modifier: Modifier, onSelect: (CoverGridSize) -> Unit) {
    val colors = Boukin.colors
    val haptics = LocalHapticFeedback.current
    val last = CoverGridSize.entries.lastIndex
    val state = remember { SliderState(size.step.toFloat(), steps = last - 1, trackRange = 0f..last.toFloat()) }
    state.value = size.step.toFloat()
    Slider(
        state = state,
        onValueChange = { value ->
            // The slider answers all along a drag, not only at a new notch.
            val picked = CoverGridSize.at(value.roundToInt())
            if (picked != size) {
                haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                onSelect(picked)
            }
        },
        modifier = modifier.testTag("grid-size-slider").semantics {
            contentDescription = L("Taille des grilles")
            stateDescription = size.label
        },
        thumb = { Box(Modifier.size(36.dp, 24.dp).shadow(3.dp, CircleShape).background(Color.White, CircleShape)) },
        track = {
            Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(colors.fill)) {
                Box(Modifier.fillMaxWidth(size.step / last.toFloat()).fillMaxHeight().background(colors.accent))
            }
        },
    )
}

/**
 * The grid as « Livres » draws it, cut at the foot of its frame: it takes what the slider leaves,
 * and neither scrolls nor opens a book.
 *
 * One grid per size, each laid out once: a new notch zooms from one to the other, as Photos does.
 * Resizing a single grid would lay out every cover again on each frame.
 */
@Composable
private fun GridPreview(size: CoverGridSize, books: List<Book>, modifier: Modifier) {
    val still = reduceMotion()
    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(26.dp))
            .background(Boukin.colors.secondaryGroupedBackground)
            .clearAndSetSemantics {},
    ) {
        val width = maxWidth
        val height = maxHeight
        // The sizes whose grid is drawn, ready to zoom to: the page opens on the chosen one alone, the
        // others follow one at a time, the nearest notches first, never all in one frame.
        var drawn by remember { mutableStateOf(setOf(size)) }
        LaunchedEffect(Unit) {
            for (other in CoverGridSize.entries.sortedBy { abs(it.step - size.step) }) {
                delay(150)
                drawn = drawn + other
            }
        }
        CoverGridSize.entries.filter { it == size || it in drawn }.forEach { sample ->
            key(sample) {
                val isShown = sample == size
                // Its first cover always as wide as the chosen size's.
                val zoom = animateFloatAsState(if (still) 1f else size.tile(width) / sample.tile(width), if (still) snap() else tween(350), label = "zoom")
                // The new size fades in over the last one, which leaves once covered: two half-faded
                // grids let the ground through.
                val fade = animateFloatAsState(
                    if (isShown) 1f else 0f,
                    if (isShown) tween(250) else tween(50, delayMillis = 300),
                    label = "fade",
                )
                GridSample(
                    sample,
                    books,
                    width,
                    height,
                    Modifier.zIndex(if (isShown) 1f else 0f).graphicsLayer {
                        transformOrigin = TransformOrigin(0f, 0f)
                        scaleX = zoom.value
                        scaleY = zoom.value
                        alpha = fade.value
                    },
                )
            }
        }
    }
}

/** The preview at one size, still: only the covers its frame shows, the last row cut. */
@Composable
private fun GridSample(size: CoverGridSize, books: List<Book>, width: Dp, height: Dp, modifier: Modifier) {
    val tile = size.tile(width)
    val rows = ceil(height / (tile * 1.5f + CoverGridSize.SPACING)).toInt()
    val count = minOf(rows * size.columns, GRID_PREVIEW_COUNT)
    CompositionLocalProvider(LocalCoverGridSize provides size) {
        Column(
            modifier
                .size(width, height)
                // Opaque, or the size before shows through blank covers and a short shelf.
                .background(Boukin.colors.secondaryGroupedBackground)
                .clipToBounds()
                .wrapContentHeight(Alignment.Top, unbounded = true),
            verticalArrangement = Arrangement.spacedBy(CoverGridSize.SPACING),
        ) {
            val shown: List<Book?> = if (books.isEmpty()) List(count) { null } else books.take(count)
            shown.chunked(size.columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(CoverGridSize.SPACING)) {
                    row.forEach { book ->
                        if (book == null) {
                            Box(Modifier.size(tile, tile * 1.5f).background(Boukin.colors.quaternaryLabel))
                        } else {
                            Box(Modifier.size(tile, tile * 1.5f).clipToBounds()) {
                                BookCover(book, tile, showsAudioTag = false, cornerRadius = 0.dp)
                                MosaicRating(book, Modifier.align(Alignment.BottomCenter))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun CoverGridSizePagePreview() = PreviewSurface {
    var size by remember { mutableStateOf(CoverGridSize.STANDARD) }
    CoverGridSizePage(size, DebugFixtures.reading + DebugFixtures.toRead) { size = it }
}

@Preview(showBackground = true)
@Composable
private fun CoverGridSizePageEmptyPreview() = PreviewSurface {
    CoverGridSizePage(CoverGridSize.LARGE, emptyList()) {}
}

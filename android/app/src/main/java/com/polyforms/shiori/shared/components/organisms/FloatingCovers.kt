package com.polyforms.shiori.shared.components.organisms

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.book.BookFixtures
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.book.PosterCover
import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.shared.components.atoms.WorkingRing
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable
import kotlin.math.max
import kotlin.math.min

/** One cover of [FloatingCovers]. */
data class FloatingItem(
    val id: String,
    val cover: Book,
    val caption: String,
    val mark: Mark = Mark.NONE,
    /** Off, the line is only said by TalkBack: a page put away is its cover alone, as a video in picture in picture. */
    val showsCaption: Boolean = true,
    /** Whether a swipe takes it away. */
    val isDismissable: Boolean = true,
) {
    /** What the cover says over the book. */
    enum class Mark {
        /** The cover alone, over its line. */
        NONE,

        /** Under the ring: the server works. */
        WORKING,

        /** It did not go through: a tap sends it again. */
        FAILED,
        ADDED,
    }
}

private val COVER_WIDTH = 88.dp

/** How many covers show behind one another at most. */
private const val STACKED = 3

/**
 * Covers floating in the bottom trailing corner of the whole app as a picture in picture does: a
 * review put away, a book being looked up, one just added. Several stack, the first in front. Swiped
 * towards the edge, one leaves.
 */
@Composable
fun FloatingCovers(items: List<FloatingItem>, onTap: (String) -> Unit, onDismiss: (String) -> Unit, modifier: Modifier = Modifier) {
    val shown = items.take(STACKED)
    // One gone stays drawn while it slides out.
    var drawn by remember { mutableStateOf(emptyList<FloatingItem>()) }
    val ids = shown.map { it.id }
    val present = shown + drawn.filter { it.id !in ids }
    LaunchedEffect(shown) { drawn = shown + drawn.filter { it.id !in ids } }
    Box(modifier) {
        present.forEach { item ->
            key(item.id) {
                val isShown = item.id in ids
                val visible = remember { MutableTransitionState(false) }
                visible.targetState = isShown
                LaunchedEffect(visible.isIdle, visible.currentState, isShown) {
                    if (!isShown && visible.isIdle && !visible.currentState) drawn = drawn.filter { it.id != item.id }
                }
                val depth = max(ids.indexOf(item.id), 0)
                val drawnDepth by animateFloatAsState(depth.toFloat(), label = "floatingDepth")
                AnimatedVisibility(
                    visible,
                    Modifier.zIndex(-depth.toFloat()).graphicsLayer {
                        transformOrigin = TransformOrigin(0.5f, 0f)
                        scaleX = 1f - 0.06f * drawnDepth
                        scaleY = scaleX
                        translationY = -9.dp.toPx() * drawnDepth
                    },
                    enter = slideInHorizontally { it } + fadeIn(),
                    exit = slideOutHorizontally { it } + fadeOut(),
                ) {
                    FloatingCover(item, isFront = depth == 0 && isShown, onTap = { onTap(item.id) }, onDismiss = { onDismiss(item.id) })
                }
            }
        }
    }
}

@Composable
private fun FloatingCover(item: FloatingItem, isFront: Boolean, onTap: () -> Unit, onDismiss: () -> Unit) {
    val density = LocalDensity.current
    // How far the thumb went, and how far the cover followed it.
    var pulled by remember { mutableFloatStateOf(0f) }
    var drag by remember { mutableFloatStateOf(0f) }
    val dismissable by rememberUpdatedState(item.isDismissable)
    // Towards the edge it hangs on; the other way, and while the request is out, it only gives a
    // little under the thumb.
    val state = rememberDraggableState { delta ->
        pulled += delta
        drag = if (dismissable && pulled > 0) pulled else pulled / 6
    }
    val haptics = LocalHapticFeedback.current
    var said by remember { mutableStateOf(item.mark) }
    LaunchedEffect(item.mark) {
        if (said == item.mark) return@LaunchedEffect
        said = item.mark
        when (item.mark) {
            FloatingItem.Mark.ADDED -> haptics.performHapticFeedback(HapticFeedbackType.Confirm)
            FloatingItem.Mark.FAILED -> haptics.performHapticFeedback(HapticFeedbackType.Reject)
            FloatingItem.Mark.WORKING, FloatingItem.Mark.NONE -> Unit
        }
    }
    val removing = L("Retirer")
    // Dark in both schemes: drawn over a cover.
    ShioriTheme(dark = true) {
        Box(
            Modifier
                .graphicsLayer {
                    translationX = drag
                    alpha = 1f - min(max(drag, 0f) / 160.dp.toPx(), 0.6f)
                }
                .shadow(12.dp, RoundedCornerShape(8.dp))
                .draggable(
                    state,
                    Orientation.Horizontal,
                    enabled = isFront,
                    onDragStarted = { pulled = drag },
                    onDragStopped = { velocity ->
                        val reach = with(density) { max(pulled, pulled + velocity * 0.2f).toDp() }
                        if (dismissable && pulled > 0 && reach > 60.dp) onDismiss() else animate(drag, 0f) { value, _ -> drag = value }
                    },
                )
                .plainClickable(enabled = isFront, onClick = onTap)
                .clearAndSetSemantics {
                    if (!isFront) {
                        hideFromAccessibility()
                    } else {
                        testTag = "floating-cover"
                        role = Role.Button
                        contentDescription = "${item.cover.title}, ${item.caption}"
                        onClick {
                            onTap()
                            true
                        }
                        if (item.isDismissable) {
                            customActions = listOf(
                                CustomAccessibilityAction(removing) {
                                    onDismiss()
                                    true
                                },
                            )
                        }
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            PosterCover(
                item.cover,
                PosterLabel(
                    caption = if (item.showsCaption) item.caption else "",
                    dimming = if (item.mark == FloatingItem.Mark.NONE) 0.12 else 0.4,
                    captionLines = if (item.mark == FloatingItem.Mark.ADDED) 2 else 1,
                ),
                width = COVER_WIDTH,
                showsEditionTags = false,
            )
            AnimatedContent(
                item.mark,
                transitionSpec = { (fadeIn() + scaleIn(initialScale = 0.6f)) togetherWith (fadeOut() + scaleOut(targetScale = 0.6f)) },
                contentAlignment = Alignment.Center,
                label = "floatingMark",
            ) { mark ->
                Box(Modifier.size(34.dp), contentAlignment = Alignment.Center) {
                    when (mark) {
                        FloatingItem.Mark.NONE -> Unit
                        FloatingItem.Mark.WORKING -> WorkingRing(size = 30.dp, color = Color.White)
                        FloatingItem.Mark.FAILED -> Icon(Symbol("arrow.clockwise"), null, Modifier.size(28.dp), tint = Color.White)
                        FloatingItem.Mark.ADDED -> Icon(Symbol("checkmark"), null, Modifier.size(28.dp), tint = Color.White)
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun FloatingCoversPreview() = PreviewSurface {
    val cover = BookFixtures.preview
    fun item(id: String, caption: String, mark: FloatingItem.Mark) = FloatingItem(id, cover, caption, mark)
    Row(Modifier.padding(24.dp), horizontalArrangement = Arrangement.spacedBy(20.dp)) {
        FloatingCovers(listOf(item("a", L("À vérifier"), FloatingItem.Mark.NONE)), {}, {})
        FloatingCovers(listOf(item("b", L("Dans la bibliothèque"), FloatingItem.Mark.ADDED)), {}, {})
        FloatingCovers(
            listOf(
                item("c", L("Réessayer"), FloatingItem.Mark.FAILED),
                item("d", L("Recherche…"), FloatingItem.Mark.WORKING),
                item("e", L("À vérifier"), FloatingItem.Mark.NONE),
            ),
            {},
            {},
        )
    }
}

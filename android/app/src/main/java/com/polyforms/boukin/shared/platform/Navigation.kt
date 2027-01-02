package com.polyforms.boukin.shared.platform

import androidx.compose.runtime.compositionLocalOf
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.hideFromAccessibility
import com.polyforms.boukin.shared.components.styles.Boukin

/**
 * A NavigationStack: screens pushed over a root, each kept alive under the next one as iOS
 * keeps them, so coming back finds a screen where it was left. `push` is
 * `navigationDestination(item:)`: the caller hands the screen to show.
 */
class Navigator(
    /** Back asked on the root itself, by its own bar or once its book is taken: closes the sheet or the cover holding the stack. */
    private val onPopRoot: (() -> Unit)? = null,
) {
    internal class Entry(val id: Long, val onPop: () -> Unit, val content: @Composable () -> Unit) {
        /** Popped, and sliding out before it leaves the stack. */
        var isLeaving by mutableStateOf(false)

        /** Where the screen is on its way in or out: 1 off the trailing edge, 0 in place. */
        val slide = Animatable(1f)
    }

    internal val entries = mutableStateListOf<Entry>()
    private var next = 0L

    /** The screens pushed and still there: one sliding out no longer counts. */
    val depth: Int get() = entries.count { !it.isLeaving }

    /** [onPop] is told when the reader leaves the screen, not when the whole stack goes with it. */
    fun push(onPop: () -> Unit = {}, content: @Composable () -> Unit) {
        entries += Entry(next++, onPop, content)
    }

    fun pop() {
        val top = entries.lastOrNull { !it.isLeaving } ?: return onPopRoot?.invoke() ?: Unit
        top.isLeaving = true
        top.onPop()
    }

    /** Back to the root: the top screen slides out, the ones under it go at once. */
    fun popToRoot() {
        val top = entries.lastOrNull { !it.isLeaving }
        val under = entries.filter { it !== top && !it.isLeaving }
        entries.removeAll(under)
        top?.isLeaving = true
        (listOfNotNull(top) + under).forEach { it.onPop() }
    }

    internal fun remove(entry: Entry) {
        entries.remove(entry)
    }
}

val LocalNavigator = staticCompositionLocalOf<Navigator?> { null }

/**
 * Whether the calling screen is the one the reader sees: a screen covered by another, or of a tab
 * left, stays composed, where iOS says it disappeared.
 */
val LocalOnScreen = compositionLocalOf { true }

/** The navigator of the stack the calling screen is in. */
val currentNavigator: Navigator
    @Composable get() = LocalNavigator.current ?: error("No navigation stack around this screen")

/** A push and a pop, as UIKit's: a critically damped spring of about half a second. */
private val slideSpring = spring<Float>(dampingRatio = 1f, stiffness = 380f, visibilityThreshold = 0.0005f)

/** How far a screen draws back, in widths, under the one sliding over it. */
private const val PARALLAX = 0.3f

/** The screens of one tab: the root, then everything pushed over it. */
@Composable
fun NavigationStack(navigator: Navigator = remember { Navigator() }, active: Boolean = true, root: @Composable () -> Unit) {
    CompositionLocalProvider(LocalNavigator provides navigator) {
        BackHandler(enabled = active && navigator.depth > 0) { navigator.pop() }
        Box(Modifier.fillMaxSize()) {
            Layer(navigator, index = -1, active) { root() }
            navigator.entries.forEachIndexed { index, entry ->
                key(entry.id) {
                    LaunchedEffect(entry.isLeaving) {
                        if (entry.isLeaving) {
                            entry.slide.animateTo(1f, slideSpring)
                            navigator.remove(entry)
                        } else {
                            entry.slide.animateTo(0f, slideSpring)
                        }
                    }
                    Layer(navigator, index, active) { entry.content() }
                }
            }
        }
    }
}

/**
 * A screen of the stack, kept composed whatever lies over it. It is drawn while nothing covers
 * it whole: on top, or under a screen on its way in or out, drawn back a little as iOS does. The
 * slide is read in the layer alone, so the animation does not recompose the screen on each frame.
 */
@Composable
private fun Layer(navigator: Navigator, index: Int, active: Boolean, content: @Composable () -> Unit) {
    // During a slide both pages draw, but only the destination owns accessibility focus.
    val foreground = index == navigator.entries.indexOfLast { !it.isLeaving }
    Box(
        Modifier
            .fillMaxSize()
            .then(if (foreground) Modifier else Modifier.clearAndSetSemantics { hideFromAccessibility() })
            .graphicsLayer {
                val entries = navigator.entries
                val own = entries.getOrNull(index)?.slide?.value ?: 0f
                var isCovered = false
                for (above in index + 1 until entries.size) if (entries[above].slide.value == 0f) isCovered = true
                val over = entries.getOrNull(index + 1)?.slide?.value ?: 1f
                alpha = if (isCovered) 0f else 1f
                translationX = size.width * (own - PARALLAX * (1f - over))
            }
            .background(Boukin.colors.groupedBackground)
            // A hit target over the whole screen, so a tap on its blank parts never reaches the
            // screen kept below it.
            .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } },
    ) {
        val isOnScreen = foreground && active && LocalOnScreen.current
        // A pushed screen holds its bar's title.
        if (index >= 0) {
            CompositionLocalProvider(LocalScreenTitle provides remember { ScreenTitle() }, LocalOnScreen provides isOnScreen) { content() }
        } else {
            CompositionLocalProvider(LocalOnScreen provides isOnScreen) { content() }
        }
    }
}

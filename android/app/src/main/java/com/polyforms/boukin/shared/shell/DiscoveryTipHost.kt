package com.polyforms.boukin.shared.shell

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.width
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.DiscoveryTipAnchor
import com.polyforms.boukin.shared.DiscoveryTips
import com.polyforms.boukin.shared.LocalDiscoveryTipAnchor
import com.polyforms.boukin.shared.LocalDiscoveryTips
import com.polyforms.boukin.shared.components.molecules.DiscoveryTipBubble
import com.polyforms.boukin.shared.components.molecules.DiscoveryTipChoice
import com.polyforms.boukin.shared.components.molecules.DiscoveryTipPlacement
import com.polyforms.boukin.shared.components.styles.LocalBackdrop
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.backdropSource
import com.polyforms.boukin.shared.components.styles.reduceMotion
import com.polyforms.boukin.shared.components.styles.rememberBackdrop
import com.polyforms.boukin.shared.discoveryTipTarget
import com.polyforms.boukin.shared.platform.LocalOnScreen
import com.polyforms.boukin.shared.platform.bottomCovered
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class TipStage { IN_BUTTON, OPEN, BACK_IN_BUTTON }

/**
 * Shows a page's first-time bubble, over the page and its bar: the first of [tips] the reader has not
 * understood and whose button (`discoveryTipTarget`) is on the page. One an opening, and one on the
 * whole screen. Put by a Screen around its page and its bar, so the buttons in the bar hear of it
 * too. Only the bubble takes a touch: the page under it stays usable. [clearBar] is how much of the
 * page's bar shows nothing, its button in sight under it.
 */
@Composable
fun DiscoveryTipHost(tips: List<DiscoveryTip>, modifier: Modifier = Modifier, clearBar: Dp = 0.dp, content: @Composable BoxScope.() -> Unit) {
    val store = LocalDiscoveryTips.current ?: DiscoveryTips.shared
    val anchor = remember { DiscoveryTipAnchor() }
    val page = remember { Any() }
    val scope = rememberCoroutineScope()
    val still = reduceMotion()
    val haptics = LocalHapticFeedback.current
    val isOnScreen = LocalOnScreen.current
    var shown by remember { mutableStateOf<DiscoveryTip?>(null) }
    var offersAlerts by remember { mutableStateOf(false) }
    var stage by remember { mutableStateOf(TipStage.IN_BUTTON) }
    var chosen by remember { mutableStateOf<DiscoveryTipChoice?>(null) }
    var halos by remember { mutableIntStateOf(0) }
    // The bubble of this opening came and went.
    var isOver by remember { mutableStateOf(false) }
    // Android is asking for the alerts: a second tap waits.
    var isAsking by remember { mutableStateOf(false) }

    fun watch() {
        if (shown == null && !isOver) anchor.watched = tips.filter(store::isWanted).toSet()
    }

    fun end() {
        isOver = true
        shown = null
        anchor.watched = emptySet()
        store.release(page)
    }

    suspend fun leave() {
        if (stage == TipStage.BACK_IN_BUTTON) return
        stage = TipStage.BACK_IN_BUTTON
        delay(if (still) 200 else 330)
        if (chosen == null) end()
    }

    // The button ticks itself, the bubble goes back into the button it showed, which answers.
    suspend fun close(tip: DiscoveryTip, choice: DiscoveryTipChoice) {
        if (chosen != null) return
        chosen = choice
        store.understand(tip)
        haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        delay(560)
        leave()
        if (!still) {
            anchor.answered += 1
            halos += 1
            delay(640)
        }
        end()
    }

    fun choose(choice: DiscoveryTipChoice) {
        val tip = shown ?: return
        if (chosen != null || stage != TipStage.OPEN || isAsking) return
        when (choice) {
            DiscoveryTipChoice.UNDERSTOOD -> scope.launch { close(tip, choice) }
            DiscoveryTipChoice.ALERTS -> {
                isAsking = true
                scope.launch {
                    try {
                        // Refused, the bubble leaves for this opening: what it shows was not said to be understood.
                        if (store.askForAlerts()) close(tip, choice) else leave()
                    } finally {
                        isAsking = false
                    }
                }
            }
        }
    }

    // A page completed after it opened may show more.
    LaunchedEffect(tips, isOnScreen) { if (isOnScreen) watch() }
    // Back on the page while the one that covered it still held the screen.
    LaunchedEffect(isOnScreen, store.holder) { if (isOnScreen && shown != null && store.holder == null) store.take(page) }
    DisposableEffect(isOnScreen) { onDispose { if (isOnScreen) store.release(page) } }
    LaunchedEffect(anchor.withdrawn) { if (shown != null && anchor.withdrawn == shown && chosen == null) leave() }
    // Understood without its "Compris": the reader did what it shows.
    val isWanted = shown?.let(store::isWanted)
    LaunchedEffect(isWanted) { if (isWanted == false && chosen == null) leave() }

    // What the bubble waits on: its button on the page, and the screen free.
    val waiting = if (isOnScreen && shown == null && !isOver) tips.firstOrNull { it in anchor.watched && it in anchor.present } else null
    val isFree = store.holder == null
    LaunchedEffect(waiting, isFree) {
        if (waiting == null || !isFree) return@LaunchedEffect
        delay(store.delayMillis)
        // The reader did what it shows before it came: its button is let go.
        if (!store.isWanted(waiting)) return@LaunchedEffect watch()
        val offers = waiting.endsInAnAlert && store.mayAskForAlerts()
        if (!store.take(page)) return@LaunchedEffect
        offersAlerts = offers
        anchor.watched = setOf(waiting)
        shown = waiting
    }

    val backdrop = rememberBackdrop()
    val tip = shown?.takeIf { store.holder === page }
    Box(modifier.fillMaxSize().onGloballyPositioned(anchor::followPage)) {
        CompositionLocalProvider(LocalDiscoveryTipAnchor provides anchor) {
            // Recorded for the bubble's blur only while there is one.
            Box(Modifier.fillMaxSize().backdropSource(if (tip != null) backdrop else null)) { content() }
        }
        if (tip != null) {
            CompositionLocalProvider(LocalBackdrop provides backdrop) {
                DiscoveryTipLayer(
                    tip, anchor, clearBar, offersAlerts, stage, chosen, halos,
                    // Once the bubble knows its height, and so the side of the button it is on.
                    onMeasured = { if (stage == TipStage.IN_BUTTON) stage = TipStage.OPEN },
                    onChoice = ::choose,
                    onEscape = { scope.launch { leave() } },
                )
            }
        }
    }
}

/**
 * The bubble over the page, following its button. The only composable that reads where the button is:
 * a scroll draws this alone again.
 */
@Composable
private fun DiscoveryTipLayer(
    tip: DiscoveryTip,
    anchor: DiscoveryTipAnchor,
    clearBar: Dp,
    offersAlerts: Boolean,
    stage: TipStage,
    chosen: DiscoveryTipChoice?,
    halos: Int,
    onMeasured: () -> Unit,
    onChoice: (DiscoveryTipChoice) -> Unit,
    onEscape: () -> Unit,
) {
    val density = LocalDensity.current
    val still = reduceMotion()
    var height by remember { mutableStateOf(0.dp) }
    var pageTop by remember { mutableStateOf(0.dp) }
    val statusBar = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val bottom = bottomCovered()
    LaunchedEffect(height > 0.dp) { if (height > 0.dp) onMeasured() }
    BoxWithConstraints(Modifier.fillMaxSize().onGloballyPositioned { at -> pageTop = with(density) { at.positionInWindow().y.toDp() } }) {
        val frame = anchor.frames[tip] ?: return@BoxWithConstraints
        val target = with(density) { DpRect(frame.left.toDp(), frame.top.toDp(), frame.right.toDp(), frame.bottom.toDp()) }
        val place = DiscoveryTipPlacement.of(
            target,
            height,
            DpSize(maxWidth, maxHeight),
            // A sheet's page starts under the status bar already.
            top = (statusBar - pageTop).coerceAtLeast(0.dp) + 56.dp,
            bottom = bottom,
            isInBar = tip.isInBar,
            clearBar = clearBar,
        )
        if (halos > 0) TipHalo(target, if (tip == DiscoveryTip.LONG_PRESS) 4.dp else null)
        val isShown = stage == TipStage.OPEN && place.isTargetVisible
        // Out of the arrow's tip, and back into it.
        val scale by animateFloatAsState(
            if (still || isShown) 1f else if (stage == TipStage.BACK_IN_BUTTON) 0.04f else 0.6f,
            if (stage == TipStage.BACK_IN_BUTTON) tween(340, easing = FastOutLinearInEasing) else spring(dampingRatio = 0.68f, stiffness = 300f),
            label = "tipScale",
        )
        val alpha by animateFloatAsState(if (isShown) 1f else 0f, tween(if (stage == TipStage.BACK_IN_BUTTON) 340 else 200), label = "tipAlpha")
        val covers = if (isShown) Modifier.semantics { dismiss { onEscape(); true } } else Modifier
        Box(
            Modifier
                .align(Alignment.TopStart)
                // Out of sight it takes no touch: the page under it does.
                .offset(place.origin.x, if (isShown || alpha > 0f || height == 0.dp) place.origin.y else maxHeight * 2)
                .width(place.width)
                .onSizeChanged { height = with(density) { it.height.toDp() } }
                .graphicsLayer {
                    this.alpha = alpha
                    scaleX = scale
                    scaleY = scale
                    transformOrigin = TransformOrigin(place.arrowX / place.width.coerceAtLeast(1.dp), if (place.isAbove) 1f else 0f)
                }
                .then(covers),
        ) {
            DiscoveryTipBubble(tip, if (place.isAdrift) null else place.arrowX, place.isAbove, offersAlerts, chosen, onChoice = onChoice)
        }
    }
}

/** The ring that leaves the button as its bubble went back into it. [radius]: the corners of what it leaves; null for a round button or a capsule. */
@Composable
private fun TipHalo(target: DpRect, radius: Dp?) {
    val out = remember { Animatable(0f) }
    LaunchedEffect(Unit) { out.animateTo(1f, tween(620, easing = LinearOutSlowInEasing)) }
    val reach = 15.dp * out.value
    val shape = if (radius == null) CircleShape else RoundedCornerShape(radius + reach)
    Box(
        Modifier
            .offset(target.left - reach, target.top - reach)
            .size(target.width + reach * 2, target.height + reach * 2)
            .graphicsLayer { alpha = 0.75f * (1f - out.value) }
            .border(2.5.dp, Boukin.colors.label, shape),
    )
}

@Preview(showBackground = true, heightDp = 400)
@Composable
private fun DiscoveryTipHostPreview() = PreviewSurface(dark = true) {
    CompositionLocalProvider(LocalDiscoveryTips provides DiscoveryTips(null, delayMillis = 0)) {
        DiscoveryTipHost(listOf(DiscoveryTip.SERIES)) {
            Text("Robin Hobb", Modifier.offset(40.dp, 100.dp).discoveryTipTarget(listOf(DiscoveryTip.SERIES)))
        }
    }
}

package com.polyforms.shiori.shared.components.molecules

import com.polyforms.shiori.shared.platform.LocalOnScreen
import android.accessibilityservice.AccessibilityServiceInfo
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onVisibilityChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.IconGesture
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.MenuEntry
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A button that takes away what it belongs to once its choice stands — a page of the home's hero, a
 * large card, a book's page: the eye widens into « Masqué », which the ink fills to say how long is
 * left to take it back, as it does a choice made of "+ Ajouter".
 */
data class Hiding(
    /** False where the row has no room for the word: the ink fills the round button. */
    val showsWord: Boolean = true,
    /**
     * Whether what it belongs to is on screen: the fill only moves under the reader's eyes, and
     * starts over when they come back.
     */
    val isShown: Boolean = true,
    /** The time is up and the choice stands: what it belongs to leaves. */
    val onHidden: () -> Unit,
)

/** The rest before the fill moves, the button still morphing, then how long it takes. */
private const val REST_MS = 300L
private const val MOVE_MS = 4_700

/**
 * The page's ink laid over a glass button, its label turned over where the ink stands. It fills the
 * button from its leading edge, « Masqué » as much as the choice made of "+ Ajouter": once it is
 * full, what the button belongs to leaves. The time only runs
 * while the button is in sight, in the app at the front, and never under TalkBack or Switch
 * Access, whose reader may need longer: what was chosen then leaves with the page, and
 * [standsWhole] says how the button looks meanwhile — a toggle that is on is inked whole, a choice
 * made stays on glass.
 */
@Composable
fun Modifier.leavingFill(isOn: Boolean, hiding: Hiding?, standsWhole: Boolean = false): Modifier {
    if (hiding == null) return this
    var isInSight by remember { mutableStateOf(false) }
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    // A page pushed over this one leaves it laid out, and "visible" to its own modifiers.
    val isOnScreen = LocalOnScreen.current
    val needsTime = needsMoreTime()
    val runs = isOn && hiding.isShown && isOnScreen && isInSight && lifecycle.isAtLeast(Lifecycle.State.RESUMED) && !needsTime
    val onHidden by rememberUpdatedState(hiding.onHidden)
    val elapsed = remember { Animatable(0f) }
    LaunchedEffect(isOn, runs) {
        if (isOn) elapsed.snapTo(0f)
        if (!runs) return@LaunchedEffect
        delay(REST_MS)
        // The clock is apart from the drawing: with animations off the fill is at its end at once.
        val drawing = launch { elapsed.animateTo(1f, tween(MOVE_MS, easing = LinearEasing)) }
        delay(MOVE_MS.toLong())
        drawing.cancel()
        onHidden()
    }
    val presence = animateFloatAsState(if (isOn) 1f else 0f, tween(200), label = "leavingFill")
    val solid = Shiori.colors.label.copy(alpha = 1f)
    val onSolid = Shiori.colors.background.copy(alpha = 1f)
    val label = rememberGraphicsLayer()
    return this
        .onVisibilityChanged(minFractionVisible = 0.5f) { isInSight = it }
        .drawWithContent {
            drawContent()
            val shown = presence.value
            val part = if (standsWhole && needsTime) 1f else elapsed.value
            if (shown == 0f || part == 0f) return@drawWithContent
            label.record { this@drawWithContent.drawContent() }
            label.colorFilter = ColorFilter.tint(onSolid)
            label.alpha = shown
            clipRect(right = size.width * part) {
                drawRoundRect(solid, cornerRadius = CornerRadius(size.height / 2), alpha = shown)
                drawLayer(label)
            }
        }
}

/** TalkBack or Switch Access is on. */
@Composable
private fun needsMoreTime(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        val manager = context.getSystemService(AccessibilityManager::class.java) ?: return@remember false
        manager.isTouchExplorationEnabled ||
            manager.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK).orEmpty()
                .any { it.id.orEmpty().contains("switchaccess", ignoreCase = true) }
    }
}

@Preview(showBackground = true)
@Composable
private fun LeavingFillPreview() = PreviewSurface(dark = true) {
    var isOn by remember { mutableStateOf(true) }
    val entries = listOf(MenuEntry.Item(L("À lire"), "bookmark") {})
    Column(Modifier.background(Color.Black).padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        ActionToggle(isOn, "eye.slash", L("Ne plus afficher"), L("Afficher à nouveau"), gesture = IconGesture.BLINK, hiding = Hiding { isOn = false }) { isOn = it }
        AddMenuButton(entries, size = AddMenuSize.PAGE, done = TakenState.Wished, onUndo = {}, leaving = Hiding {})
    }
}

package com.polyforms.shiori.shared.components.molecules

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.unit.Constraints
import com.polyforms.shiori.shared.components.styles.actionLabelStyle
import com.polyforms.shiori.shared.components.styles.actionForeground
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.ActionButton
import com.polyforms.shiori.shared.components.styles.ActionFill
import com.polyforms.shiori.shared.components.styles.ActionShape
import com.polyforms.shiori.shared.components.styles.IconGesture
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.iconGesture
import com.polyforms.shiori.shared.components.styles.refusalShake
import com.polyforms.shiori.shared.platform.ConfirmationChoice
import com.polyforms.shiori.shared.platform.ConfirmationSheet
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A round button that stands for a state the reader turns on and off: the alerts of a series or
 * an edition, a book set aside. It draws one symbol, the action, in both states; only the fill
 * says the state: on, black on white; off, white on glass. TalkBack says what a tap does.
 *
 * The tap answers at once, before the server: the caller turns the state over as soon as asked,
 * the symbol is replaced in place, and the phone taps back, firmer on than off. Should the state
 * fall back once the call settled, the server refused: the button shakes with an error tap.
 */
@Composable
fun ActionToggle(
    isOn: Boolean,
    symbol: String,
    turnOnLabel: String,
    turnOffLabel: String,
    modifier: Modifier = Modifier,
    size: Dp = 50.dp,
    gesture: IconGesture? = null,
    /** Asked before turning the state off; null turns it off at once. Turning it on never asks. */
    turnOffConfirmation: String? = null,
    /**
     * Set where turning it on takes away what the button belongs to: a page of the home's hero, a
     * large card, a book's page. Null keeps the round button.
     */
    hiding: Hiding? = null,
    onToggle: suspend (Boolean) -> Unit,
) {
    val latest by rememberUpdatedState(isOn)
    var refusals by remember { mutableIntStateOf(0) }
    var turns by remember { mutableIntStateOf(0) }
    var confirmsTurnOff by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val first = remember { mutableStateOf(true) }
    LaunchedEffect(isOn) {
        if (first.value) first.value = false
        else haptics.performHapticFeedback(if (isOn) HapticFeedbackType.Confirm else HapticFeedbackType.ContextClick)
    }

    fun turnOver() {
        val wanted = !isOn
        turns += 1
        val turn = turns
        scope.launch {
            onToggle(wanted)
            // The caller turned the state over at once; back where it was once the call
            // settled, the server said no.
            delay(50)
            // Turned over again since, the state is that tap's to judge.
            if (turn == turns && latest != wanted) refusals += 1
        }
    }

    fun tapped() {
        if (isOn && turnOffConfirmation != null) confirmsTurnOff = true else turnOver()
    }

    if (hiding != null) {
        val isSmall = size < 44.dp
        val saysWord = isOn && hiding.showsWord
        Box(modifier.refusalShake(refusals)) {
            ActionButton(
                onClick = { tapped() },
                modifier = Modifier.semantics {
                    contentDescription = if (isOn) turnOffLabel else turnOnLabel
                    selected = isOn
                },
                // Always on glass: the ink that drains is laid over it.
                fill = ActionFill.GLASS,
                shape = if (saysWord) ActionShape.CAPSULE else ActionShape.CIRCLE,
                height = size,
                over = Modifier.leavingFill(isOn, LeavingDirection.DRAINS, hiding),
                labelPadding = if (isSmall) 10.dp else 16.dp,
            ) {
                Icon(
                    Symbol(symbol),
                    null,
                    Modifier.size(if (isSmall) 15.dp else 22.dp).iconGesture(gesture, turns),
                    tint = actionForeground(ActionFill.GLASS),
                )
                if (saysWord) {
                    Text(L("Masqué"), style = actionLabelStyle(size), color = actionForeground(ActionFill.GLASS), maxLines = 1)
                }
            }
            // "+ Ajouter" gone, the button stands further left than the eye pressed: a second tap on
            // the same spot still takes it back.
            if (saysWord) {
                Box(
                    Modifier
                        .align(Alignment.CenterEnd)
                        .layout { measurable, _ ->
                            val room = measurable.measure(Constraints.fixed((size * 1.2f).roundToPx(), size.roundToPx()))
                            layout(0, room.height) { room.place(0, 0) }
                        }
                        .clearAndSetSemantics {}
                        .clickable(remember { MutableInteractionSource() }, null) { tapped() },
                )
            }
        }
    } else ActionButton(
        onClick = { tapped() },
        modifier = modifier.refusalShake(refusals).semantics { contentDescription = if (isOn) turnOffLabel else turnOnLabel },
        fill = if (isOn) ActionFill.WHITE else ActionFill.GLASS,
        shape = ActionShape.CIRCLE,
        height = size,
    ) {
        AnimatedContent(isOn, transitionSpec = { (scaleIn(initialScale = 0.6f) + fadeIn()) togetherWith (scaleOut(targetScale = 0.6f) + fadeOut()) }, label = "toggle") { on ->
            Icon(
                Symbol(symbol),
                null,
                Modifier.size(if (size >= 44.dp) 22.dp else 15.dp).iconGesture(gesture, turns),
                tint = actionForeground(if (on) ActionFill.WHITE else ActionFill.GLASS),
            )
        }
    }
    if (confirmsTurnOff && turnOffConfirmation != null) {
        ConfirmationSheet(turnOffConfirmation, listOf(ConfirmationChoice(turnOffLabel, destructive = true) { turnOver() })) { confirmsTurnOff = false }
    }
}

@Preview(showBackground = true)
@Composable
private fun ActionTogglePreview() = PreviewSurface(dark = true) {
    var on by remember { mutableStateOf(false) }
    Row(Modifier.background(Color(0xFF3F51B5)).padding(16.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        ActionToggle(on, "bell", L("Suivre"), L("Ne plus suivre"), gesture = IconGesture.SWING, turnOffConfirmation = L("Ne plus suivre la série ?")) { on = it }
        ActionToggle(true, "eye.slash", L("Pas intéressé"), L("Ça m'intéresse finalement")) {}
        ActionToggle(false, "eye.slash", L("Pas intéressé"), L("Ça m'intéresse finalement")) {}
    }
}

package com.polyforms.shiori.shared.components.molecules

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.platform.blocksTouches

/**
 * The content under a row of filter pills, while a filter never shown is on its way: what is drawn
 * belongs to the filter before, so it dims and stops answering taps, then gives way to the new
 * content in one beat — the old leaves at once, the new fades in — rather than being retouched
 * into it, covers fading in place while others slide through them.
 *
 * [id] is the filter the content drawn is that of; it changes only once the new content is there.
 * [isSwitching]: a filter is chosen whose content has not arrived.
 */
@Composable
fun <T> ReplacedOnSwitch(
    id: T,
    isSwitching: Boolean,
    modifier: Modifier = Modifier,
    spacing: Dp = 0.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val dimming by animateFloatAsState(if (isSwitching) 0.35f else 1f, label = "switching")
    // The first content is there at once; each one after fades in where the old one stood.
    var replaced by remember { mutableStateOf(false) }
    key(id) {
        val appearing = remember { Animatable(if (replaced) 0f else 1f) }
        LaunchedEffect(Unit) {
            replaced = true
            appearing.animateTo(1f)
        }
        Column(
            modifier.graphicsLayer { alpha = dimming * appearing.value }.blocksTouches(isSwitching),
            verticalArrangement = Arrangement.spacedBy(spacing),
            content = content,
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun ReplacedOnSwitchPreview() = PreviewSurface {
    ReplacedOnSwitch("fantasy", isSwitching = true) { Text("Fantasy rails, dimmed while science fiction loads") }
}

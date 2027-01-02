package com.polyforms.boukin.shared.components.molecules

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Motion
import com.polyforms.boukin.shared.components.styles.Boukin

/** Where the reader stands among a carousel's pages: a dot each, the current one drawn long. */
@Composable
fun PageDots(count: Int, index: Int, modifier: Modifier = Modifier) {
    val said = L("Page %lld sur %lld", index + 1, count)
    Row(modifier.clearAndSetSemantics { contentDescription = said }, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        repeat(count) { page ->
            val isOn = page == index
            val width by animateDpAsState(if (isOn) 22.dp else 7.dp, Motion.snappy(), label = "dot")
            Box(Modifier.size(width, 7.dp).background(Boukin.colors.label.copy(alpha = if (isOn) 0.95f else 0.4f), CircleShape))
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun PageDotsPreview() = PreviewSurface {
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        PageDots(3, 0)
        PageDots(3, 2)
    }
}

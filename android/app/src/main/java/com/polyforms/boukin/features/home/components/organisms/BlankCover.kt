package com.polyforms.boukin.features.home.components.organisms

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.components.styles.pageInk

val blankCoverSize = DpSize(130.dp, 192.dp)
val blankCoverShape = RoundedCornerShape(10.dp)

/** A glass cover with no book on it, for the home hero's stacks: a prompt, the way to the first selection. */
@Composable
fun BlankCover(modifier: Modifier = Modifier, scale: Float = 1f) {
    Box(
        modifier.size(blankCoverSize * scale)
            .background(Brush.linearGradient(listOf(pageInk(0.2f), pageInk(0.06f))), blankCoverShape)
            .border(1.dp, pageInk(0.24f), blankCoverShape),
    )
}

@Preview(showBackground = true)
@Composable
private fun BlankCoverPreview() = PreviewSurface { BlankCover() }

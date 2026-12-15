package com.polyforms.shiori.shared.components.molecules

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.matchParentSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.CoverEffect
import com.polyforms.shiori.shared.CoverEffectImage
import com.polyforms.shiori.shared.components.styles.Shiori

/**
 * A cover's foot in a mosaic: one short mark in white on a blur of the cover, fading up into it.
 * The library draws its stars, progress or heart there; the pile and the wishlist, a line of text.
 * One look for the three lists. Without a cover to blur, a darkened fade stands in.
 */
@Composable
fun CoverFoot(coverURL: String?, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        if (coverURL != null) {
            CoverEffectImage(
                coverURL,
                CoverEffect.Melt(blur = 12, fadeStart = 0.0, fadeEnd = 0.5, dimming = 0.0),
                Modifier.matchParentSize(),
            )
        } else {
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.55f)))))
        }
        Box(Modifier.padding(start = 2.dp, end = 2.dp, top = 10.dp, bottom = 4.dp), contentAlignment = Alignment.Center) { content() }
    }
}

/** A line of text at a cover's foot. */
@Composable
fun CoverFoot(coverURL: String?, text: String, modifier: Modifier = Modifier) =
    CoverFoot(coverURL, modifier) { CoverFootText(text) }

/** The text of a cover's foot: small, on one line, and grown with the reader's text size. */
@Composable
fun CoverFootText(text: String) {
    Text(
        text,
        style = Shiori.type.caption2.copy(fontSize = 10.sp, fontWeight = FontWeight.SemiBold, shadow = Shadow(Color.Black.copy(alpha = 0.45f), blurRadius = 4f)),
        color = Color.White,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        textAlign = TextAlign.Center,
    )
}

@Preview(showBackground = true)
@Composable
private fun CoverFootPreview() = PreviewSurface {
    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("68%", "Sortie 12 mars", "Audible").forEach { text ->
            Box(Modifier.size(70.dp, 105.dp).background(Color(0xFFE08A2C))) {
                CoverFoot(null, text, Modifier.align(Alignment.BottomCenter))
            }
        }
    }
}

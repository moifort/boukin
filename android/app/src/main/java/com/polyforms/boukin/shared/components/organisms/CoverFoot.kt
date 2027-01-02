package com.polyforms.boukin.shared.components.organisms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.CoverEffect
import com.polyforms.boukin.shared.CoverEffectImage
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.components.LocalCoverGridSize
import com.polyforms.boukin.shared.components.styles.Boukin

/** What a cover set aside is drawn through: black and white, and dimmed as much as the cover above the foot. */
private val setAsideMatrix = ColorMatrix().apply {
    setToSaturation(0f)
    val keep = 1f - PosterLabel.SET_ASIDE_DIMMING.toFloat()
    for (row in 0..2) for (column in 0..2) this[row, column] = this[row, column] * keep
}

/**
 * A cover's foot in a mosaic: one short mark in white on a blur of the cover, fading up into it.
 * The library draws its stars, progress or heart there; the pile and the wishlist, a line of text.
 * One look for the three lists. The blur is computed once per cover ([CoverEffect.Foot]) and
 * stretched to the foot, whatever the size of the grid.
 */
@Composable
fun CoverFoot(
    book: Book,
    modifier: Modifier = Modifier,
    /** Over a cover set aside: in black and white, and dimmed as much. */
    isGreyed: Boolean = false,
    content: @Composable () -> Unit,
) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        val url = book.coverURL
        // The typeset stand-in has no photo to blur: its own ground, over its print.
        val ground: @Composable (Modifier) -> Unit = { frame ->
            val tint = book.coverTintDeep.let { if (isGreyed) it.setAside() else it }
            Box(frame.background(Brush.verticalGradient(0f to tint.copy(alpha = 0f), 0.5f to tint)))
        }
        if (url != null) {
            CoverEffectImage(
                url,
                CoverEffect.Foot,
                Modifier.matchParentSize(),
                colorFilter = if (isGreyed) ColorFilter.colorMatrix(setAsideMatrix) else null,
            ) { ground(Modifier.fillMaxSize()) }
        } else {
            ground(Modifier.matchParentSize())
        }
        Box(Modifier.padding(start = 2.dp, end = 2.dp, top = 10.dp, bottom = 4.dp), contentAlignment = Alignment.Center) { content() }
    }
}

/** The colour as [setAsideMatrix] draws it. */
private fun Color.setAside(): Color {
    val grey = (0.213f * red + 0.715f * green + 0.072f * blue) * (1f - PosterLabel.SET_ASIDE_DIMMING.toFloat())
    return Color(grey, grey, grey, alpha)
}

/** A line of text at a cover's foot. */
@Composable
fun CoverFoot(book: Book, text: String, modifier: Modifier = Modifier, isGreyed: Boolean = false) =
    CoverFoot(book, modifier, isGreyed) { CoverFootText(text) }

/** The text of a cover's foot: small, on one line, and grown with the reader's text size and the grid's covers. */
@Composable
fun CoverFootText(text: String) {
    Text(
        text,
        style = Boukin.type.caption2.copy(
            fontSize = 10.sp * LocalCoverGridSize.current.footScale,
            lineHeight = 13.sp * LocalCoverGridSize.current.footScale,
            fontWeight = FontWeight.SemiBold,
            shadow = Shadow(Color.Black.copy(alpha = 0.45f), blurRadius = 4f),
        ),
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
        DebugFixtures.reading.zip(listOf("68%", "Sortie 12 mars", "Audible")).forEach { (book, text) ->
            Box(Modifier.width(70.dp)) {
                BookCover(book, 70.dp, showsAudioTag = false, cornerRadius = 4.dp)
                CoverFoot(book, text, Modifier.align(Alignment.BottomCenter))
            }
        }
    }
}

package com.polyforms.shiori.shared.components.atoms

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.components.organisms.CoverPrint
import com.polyforms.shiori.shared.components.styles.Shiori

/**
 * A title that never splits a word across two lines. A line too narrow for its widest word — a
 * Serbian title in capitals beside a pill, at a large text size — sets the whole title smaller
 * rather than cutting the word, down to half its size; under that it wraps as any text does.
 */
@Composable
fun WholeWordsText(text: String, modifier: Modifier = Modifier, style: TextStyle = Shiori.type.body, maxLines: Int = 2) {
    val measurer = rememberTextMeasurer()
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val lineWidth = constraints.maxWidth.toFloat()
        val scale = remember(text, style, lineWidth) {
            if (lineWidth <= 0f || !constraints.hasBoundedWidth || !style.fontSize.isSpecified) {
                1f
            } else {
                val units = CoverPrint.units(text)
                WholeWords.scale(lineWidth) { factor ->
                    val sized = style.copy(fontSize = style.fontSize * factor)
                    units.maxOfOrNull { measurer.measure(it, sized, softWrap = false, maxLines = 1).size.width.toFloat() } ?: 0f
                }
            }
        }
        val shown = if (scale == 1f) style else style.copy(
            fontSize = style.fontSize * scale,
            lineHeight = if (style.lineHeight.isSpecified) style.lineHeight * scale else style.lineHeight,
        )
        Text(text, style = shown, maxLines = maxLines)
    }
}

object WholeWords {
    /** The smallest share of its size a title is set at to keep its words whole. */
    const val SMALLEST_SCALE = 0.5f

    /** The share of its size at which the widest word fits the line, never above 1 nor under half. [widest] measures at a share. */
    fun scale(lineWidth: Float, widest: (Float) -> Float): Float {
        val target = lineWidth * 0.98f
        var scale = 1f
        repeat(6) {
            val measured = widest(scale)
            if (measured <= target) return scale
            scale = maxOf(SMALLEST_SCALE, scale * target / measured)
            if (scale == SMALLEST_SCALE) return scale
        }
        return maxOf(SMALLEST_SCALE, scale * 0.97f)
    }
}

@Preview(showBackground = true)
@Composable
private fun WholeWordsTextPreview() = PreviewSurface {
    Column(Modifier.padding(16.dp)) {
        WholeWordsText("ДОБРОТОЉУБЉЕ", Modifier.width(110.dp))
        WholeWordsText("Jedan dan Ivana Denisoviča", Modifier.width(110.dp))
    }
}

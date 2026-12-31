package com.polyforms.shiori.shared.components.molecules

import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.height
import com.polyforms.shiori.shared.components.atoms.OutlinedTag
import com.polyforms.shiori.shared.components.styles.ultraThinDark
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.components.styles.Shiori
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import com.polyforms.shiori.PreviewSurface

/** A compact leaf's height, which a cover keeps clear for its stand-in. */
val COMPACT_LEAF_HEIGHT = 36.dp

/**
 * A release date as a calendar leaf: day over month, month over year, or the year alone. Over a
 * card's own colours it stands on glass, in white; over a page's hero it takes the ink of the text
 * beside it, black in light mode.
 */
@Composable
fun ReleaseDateBadge(
    date: String,
    onGlass: Boolean = false,
    ink: Color = Color.White,
    /**
     * Over a cover drawn sharp rather than a card's blurred colours: the print is veiled dark behind
     * the day, as [OutlinedTag] does, where a pale glass let it show through.
     */
    isOnCover: Boolean = false,
    /** On the corner of a rail's cover: a smaller leaf, as wide as its month needs, always over a sharp cover. */
    isCompact: Boolean = false,
) {
    val parts = date.split("-").mapNotNull { it.toIntOrNull() }
    fun month(n: Int) = if (onGlass) ReleaseDateText.clippedMonths.getOrElse(n - 1) { "" } else ReleaseDateText.shortMonth(n)
    val top = when (parts.size) {
        3 -> "${parts[2]}"
        2 -> month(parts[1])
        else -> parts.firstOrNull()?.toString() ?: ""
    }
    val bottom = when (parts.size) {
        3 -> month(parts[1])
        2 -> parts[0].toString()
        else -> null
    }
    val colors = Shiori.colors
    val shape = RoundedCornerShape(if (onGlass && !isCompact) 10.dp else 8.dp)
    Column(
        Modifier
            .then(if (isCompact) Modifier.height(COMPACT_LEAF_HEIGHT).widthIn(min = 34.dp) else Modifier.size(48.dp))
            .semantics { contentDescription = ReleaseDateText.phrase(date) }
            .then(
                if (onGlass) Modifier.then(if (isOnCover || isCompact) Modifier.ultraThinDark(shape) else Modifier.background(Color.White.copy(alpha = 0.15f), shape)).border(1.dp, ink, shape)
                else Modifier.border(1.dp, colors.quaternaryLabel, shape),
            )
            .padding(horizontal = if (isCompact) 5.dp else 0.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(if (onGlass && !isCompact) 1.dp else 0.dp, Alignment.CenterVertically),
    ) {
        Text(
            top,
            style = when {
                isCompact -> Shiori.type.subheadline.copy(fontWeight = FontWeight.Bold, lineHeight = 18.sp)
                onGlass -> Shiori.type.headline.copy(fontWeight = FontWeight.Bold)
                else -> Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold)
            },
            color = if (onGlass) ink else colors.label,
            maxLines = 1,
        )
        if (bottom != null) {
            Text(
                bottom,
                style = when {
                    isCompact -> Shiori.type.caption2.copy(fontSize = 9.sp, lineHeight = 11.sp, fontWeight = FontWeight.SemiBold)
                    onGlass -> Shiori.type.caption2.copy(fontWeight = FontWeight.SemiBold)
                    else -> Shiori.type.caption2
                },
                color = if (onGlass) ink.copy(alpha = 0.75f) else colors.secondaryLabel,
                maxLines = 1,
            )
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun ReleaseDateBadgePreview() = PreviewSurface {
    val day = java.time.LocalDate.now().plusDays(4).toString()
    Row(Modifier.background(Color.Gray).padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ReleaseDateBadge(day)
        ReleaseDateBadge(day, onGlass = true)
        ReleaseDateBadge(day, onGlass = true, isOnCover = true)
        ReleaseDateBadge(day, onGlass = true, isCompact = true)
    }
}

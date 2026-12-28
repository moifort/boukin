package com.polyforms.shiori.shared.components.molecules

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
    val shape = RoundedCornerShape(if (onGlass) 10.dp else 8.dp)
    Column(
        Modifier
            .size(48.dp)
            .semantics { contentDescription = ReleaseDateText.phrase(date) }
            .then(
                if (onGlass) Modifier.then(if (isOnCover) Modifier.ultraThinDark(shape) else Modifier.background(Color.White.copy(alpha = 0.15f), shape)).border(1.dp, ink, shape)
                else Modifier.border(1.dp, colors.quaternaryLabel, shape),
            ),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(if (onGlass) 1.dp else 0.dp, Alignment.CenterVertically),
    ) {
        Text(
            top,
            style = if (onGlass) Shiori.type.headline.copy(fontWeight = FontWeight.Bold) else Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = if (onGlass) ink else colors.label,
            maxLines = 1,
        )
        if (bottom != null) {
            Text(
                bottom,
                style = if (onGlass) Shiori.type.caption2.copy(fontWeight = FontWeight.SemiBold) else Shiori.type.caption2,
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
    }
}

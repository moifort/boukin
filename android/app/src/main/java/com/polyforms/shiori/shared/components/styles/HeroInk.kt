package com.polyforms.shiori.shared.components.styles

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * The page's ink for a line of a hero over a cover's wash, at `alpha`. In light the lesser lines —
 * an author, a date, an origin, a chevron — never fall under 70 % of the ink, so they keep 4.5:1
 * over any cover's pale wash; dark keeps each line's own ink.
 */
@Composable
fun heroInk(alpha: Float = 1f): Color {
    val colors = Shiori.colors
    val ink = colors.label.copy(alpha = 1f)
    return ink.copy(alpha = if (colors.isDark) alpha else maxOf(alpha, 0.7f))
}

/** The page's ink at exactly `alpha`: a hero's fills and rims, which follow the scheme as its text does. */
@Composable
fun pageInk(alpha: Float = 1f): Color = Shiori.colors.label.copy(alpha = alpha)

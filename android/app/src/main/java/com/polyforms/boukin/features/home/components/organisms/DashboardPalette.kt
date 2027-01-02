package com.polyforms.boukin.features.home.components.organisms

import androidx.compose.runtime.Composable
import com.polyforms.boukin.shared.components.styles.Boukin

/** The dashboard's colours, one per measure. */
object DashboardPalette {
    val books @Composable get() = Boukin.colors.pink
    val pages @Composable get() = Boukin.colors.green
    val duration @Composable get() = Boukin.colors.cyan
    val pile @Composable get() = Boukin.colors.orange
    val others @Composable get() = Boukin.colors.gray
    val genres @Composable get() = listOf(Boukin.colors.blue, Boukin.colors.orange, Boukin.colors.teal, Boukin.colors.brown)
}

package com.polyforms.boukin.features.genre.components.organisms

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.news.components.organisms.NewsLargeCardMetrics
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol

/**
 * The place of a genre's popular books while no store chart answers for it: three glass covers
 * fanned out, a star on the front one, beside what will show there. As tall as the cards it stands for.
 */
@Composable
fun PendingChartCard(modifier: Modifier = Modifier) {
    val colors = Boukin.colors
    // iOS's secondarySystemBackground: a step above the page in either appearance.
    val ground = if (colors.isDark) colors.secondaryGroupedBackground else colors.groupedBackground
    Row(
        modifier
            .fillMaxWidth()
            .background(ground, RoundedCornerShape(18.dp))
            .heightIn(min = NewsLargeCardMetrics.height)
            .padding(horizontal = 14.dp)
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.width(NewsLargeCardMetrics.coverWidth).align(Alignment.CenterVertically), contentAlignment = Alignment.Center) {
            GlassCover(Modifier.offset((-10).dp, 3.dp).rotate(-7f))
            GlassCover(Modifier.offset(10.dp, 4.dp).rotate(6f))
            Box(Modifier.background(ground, CoverShape), contentAlignment = Alignment.Center) {
                GlassCover()
                Icon(Symbol("star.fill"), null, Modifier.size(20.dp), tint = colors.label)
            }
        }
        Column(Modifier.weight(1f).padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(L("Pas encore de classement"), style = Boukin.type.headline, color = colors.label)
            Text(L("Les livres les mieux notés du genre s'afficheront ici."), style = Boukin.type.subheadline, color = colors.secondaryLabel)
        }
    }
}

private val CoverShape = RoundedCornerShape(7.dp)

@Composable
private fun GlassCover(modifier: Modifier = Modifier) {
    val ink = Boukin.colors.label
    Box(
        modifier
            .size(66.dp, 99.dp)
            .background(Brush.linearGradient(listOf(ink.copy(alpha = 0.2f), ink.copy(alpha = 0.06f))), CoverShape)
            .border(0.5.dp, ink.copy(alpha = 0.18f), CoverShape),
    )
}

@Preview(showBackground = true)
@Composable
private fun PendingChartCardPreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black).padding(20.dp)) { PendingChartCard() }
}

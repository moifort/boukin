package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.grouped
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol

/** The genre of the longest books, the one read fastest, the one most dropped. Only records a genre holds take a place. */
@Composable
fun GenreRecordsCard(longest: GenreInsights.LongestRecord?, fastest: GenreInsights.FastestRecord?, mostDropped: GenreInsights.DroppedRecord?) {
    val colors = Shiori.colors
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        longest?.let {
            Record(
                "books.vertical.fill", colors.purple, it.genre, it.averagePages.grouped(), if (it.averagePages == 1) L("page") else L("pages"),
                L("Les plus longs, %@, %lld pages en moyenne", it.genre.label, it.averagePages), Modifier.weight(1f),
            )
        }
        fastest?.let {
            Record(
                "hare.fill", colors.mint, it.genre, it.averageDays.grouped(), if (it.averageDays == 1) L("jour") else L("jours"),
                L("Les plus vite lus, %@, %lld jours en moyenne", it.genre.label, it.averageDays), Modifier.weight(1f),
            )
        }
        mostDropped?.let {
            Record(
                "hand.thumbsdown.fill", colors.red, it.genre, "${it.droppedCount} / ${it.startedCount}", if (it.droppedCount == 1) L("abandon") else L("abandons"),
                L("Le plus abandonné, %@, %lld sur %lld commencés", it.genre.label, it.droppedCount, it.startedCount), Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun Record(symbol: String, tint: Color, genre: BookGenre, value: String, unit: String, spoken: String, modifier: Modifier) {
    val shape = RoundedCornerShape(topStart = 50.dp, topEnd = 50.dp, bottomStart = 20.dp, bottomEnd = 20.dp)
    Column(
        modifier
            .heightIn(min = 159.dp)
            .background(Brush.verticalGradient(listOf(lerp(tint, Color.White, 0.3f).copy(alpha = 0.3f), Color.White.copy(alpha = 0.065f))), shape)
            .padding(horizontal = 6.dp, vertical = 14.dp)
            .clearAndSetSemantics { contentDescription = spoken },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.height(33.dp), contentAlignment = Alignment.Center) {
            Icon(Symbol(symbol), null, Modifier.size(29.dp), tint = lerp(tint, Color.White, 0.38f))
        }
        Text(
            value,
            Modifier.padding(top = 14.dp),
            style = Shiori.type.title.copy(fontSize = 26.sp, lineHeight = 30.sp, fontWeight = FontWeight.Black),
            color = Color.White,
            maxLines = 1,
            softWrap = false,
        )
        Text(unit, style = Shiori.type.caption, color = Color.White.copy(alpha = 0.78f), maxLines = 1)
        Text(genre.shortLabel, Modifier.padding(top = 12.dp), style = Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = Color.White, maxLines = 1)
    }
}

@Preview(showBackground = true)
@Composable
private fun GenreRecordsCardPreview() = PreviewSurface(dark = true) {
    val insights = DebugFixtures.genreInsights
    Box(Modifier.background(Color.Black).padding(20.dp)) {
        GenreRecordsCard(insights.longest, insights.fastest, insights.mostDropped)
    }
}

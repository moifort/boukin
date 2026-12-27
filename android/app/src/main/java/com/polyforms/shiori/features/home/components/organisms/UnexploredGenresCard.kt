package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.components.styles.pressEffect
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.grouped
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.color

/** Genres still to discover, with a bookmark for books already waiting on the pile. Each opens the genre's page. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UnexploredGenresCard(unexplored: List<GenreInsights.Unexplored>, onOpen: (BookGenre) -> Unit) {
    val bookmark = lerp(Shiori.colors.orange, Color.White, 0.35f)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        unexplored.forEach { item ->
            val tint = lerp(item.genre.tint.color(), Color.White, 0.22f)
            val press = remember { MutableInteractionSource() }
            val isPressed by press.collectIsPressedAsState()
            Row(
                Modifier
                    // The pill's own fill, with the press every action button shares.
                    .pressEffect(isPressed)
                    .clip(CircleShape)
                    .clickable(press, indication = null) { onOpen(item.genre) }
                    .heightIn(min = 40.dp)
                    .background(tint.copy(alpha = if (item.pileCount > 0) 0.38f else 0.17f), CircleShape)
                    .padding(horizontal = 13.dp)
                    .clearAndSetSemantics {
                        contentDescription = if (item.pileCount > 0) "${item.genre.label}, ${L("%lld sur la pile", item.pileCount)}" else item.genre.label
                        role = Role.Button
                        onClick {
                            onOpen(item.genre)
                            true
                        }
                    },
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Symbol(item.genre.symbol), null, Modifier.size(16.dp), tint = tint)
                Text(item.genre.label, style = Shiori.type.subheadline.copy(fontWeight = FontWeight.Medium), color = Color.White)
                if (item.pileCount > 0) {
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Symbol("bookmark.fill"), null, Modifier.size(12.dp), tint = bookmark)
                        Text(item.pileCount.grouped(), style = Shiori.type.footnote.copy(fontWeight = FontWeight.Bold), color = bookmark)
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun UnexploredGenresCardPreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black).padding(20.dp)) {
        UnexploredGenresCard(DebugFixtures.genreInsights.unexplored) {}
    }
}

package com.polyforms.shiori.features.home.components.pages

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.features.home.HomeFixtures
import com.polyforms.shiori.features.home.components.organisms.FormatsCard
import com.polyforms.shiori.features.home.components.organisms.GenreHighlights
import com.polyforms.shiori.features.home.components.organisms.GenreRecordsCard
import com.polyforms.shiori.features.home.components.organisms.TasteMap
import com.polyforms.shiori.features.home.components.organisms.UnexploredGenresCard
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.glass
import com.polyforms.shiori.shared.grouped
import com.polyforms.shiori.shared.platform.pageEndRoom
import java.text.NumberFormat
import java.util.Locale

/** A genre's share is relative to every book read, unclassified ones included. */
data class ReadingFigures(val total: Int, val percentages: Boolean = false) {
    fun display(count: Int): String {
        if (!percentages || total <= 0) return count.grouped()
        return NumberFormat.getPercentInstance(Locale.getDefault()).apply { maximumFractionDigits = 0 }.format(count.toDouble() / total)
    }
}

/**
 * What the reader's genres say of them, on the statistics' black wall: the genre picked opening out
 * into its last covers, the others as posters, then the taste map, the formats, the records and
 * the genres still to explore. Counts always come from the whole library's insights; [books] (the
 * statistics' years, which may still be loading) only lend their covers.
 */
@Composable
fun GenreInsightsPage(
    insights: GenreInsights,
    books: List<Book> = emptyList(),
    percentages: Boolean = false,
    /** A genre to explore tapped: its page. */
    onExplore: (BookGenre) -> Unit,
) {
    val figures = ReadingFigures(insights.readCount, percentages)
    val byGenre = books.groupBy { it.genre ?: BookGenre.OTHER }
    val byFormat = books.groupBy { it.format }
    // The bar's height over the status bar: the genre's backdrop runs under both.
    val top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 56.dp
    Column(
        Modifier.fillMaxSize().background(Color.Black).verticalScroll(rememberScrollState()).padding(bottom = pageEndRoom()),
        verticalArrangement = Arrangement.spacedBy(34.dp),
    ) {
        if (insights.shares.isEmpty()) {
            EmptyState(
                "books.vertical",
                if (insights.readCount == 0) L("Aucun livre lu") else L("Aucun genre renseigné"),
                "",
                Modifier.padding(top = top).fillMaxWidth().heightIn(min = 160.dp),
            )
        } else {
            GenreHighlights(insights.shares, byGenre, figures, topRoom = top)
        }
        val average = insights.averageRating
        if (insights.tastes.size >= 3 && average != null) {
            Section(L("Goûts")) { TasteMap(insights.tastes, average, insights.gem) }
        }
        if (insights.formats.isNotEmpty()) {
            Section(L("Formats")) { FormatsCard(insights.formats, byFormat, figures) }
        }
        if (insights.longest != null || insights.fastest != null || insights.mostDropped != null) {
            Section(L("Records")) { GenreRecordsCard(insights.longest, insights.fastest, insights.mostDropped) }
        }
        if (insights.unexplored.isNotEmpty()) {
            Section(L("À explorer")) { UnexploredGenresCard(insights.unexplored, onExplore) }
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text(title, Modifier.semantics { heading() }, style = Shiori.type.title2, color = Color.White)
        content()
    }
}

/**
 * The bar's switch between the books read and their shares: the book and its count, or a percent
 * sign once the shares are shown.
 */
@Composable
fun GenreMeasureButton(readCount: Int, percentages: Boolean, onToggle: () -> Unit) {
    Row(
        Modifier
            .height(44.dp)
            .clip(CircleShape)
            .glass(CircleShape)
            .clickable(onClick = onToggle)
            .padding(horizontal = if (percentages) 11.dp else 14.dp)
            .clearAndSetSemantics {
                role = Role.Button
                contentDescription = if (percentages) L("Afficher le nombre de livres") else L("Afficher les pourcentages")
                stateDescription = if (readCount == 1) L("1 livre") else L("%lld livres", readCount)
            },
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (percentages) {
            Icon(Symbol("percent"), null, Modifier.size(22.dp), tint = Color.White)
        } else {
            Icon(Symbol("book"), null, Modifier.size(17.dp), tint = Color.White)
            Text(readCount.grouped(), style = Shiori.type.body.copy(fontWeight = FontWeight.SemiBold), color = Color.White)
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun GenreInsightsPagePreview() = PreviewSurface(dark = true) {
    Box(Modifier.fillMaxSize()) {
        GenreInsightsPage(DebugFixtures.genreInsights, HomeFixtures.readingYears.flatMap { it.books }) {}
        Box(Modifier.align(Alignment.TopEnd).padding(16.dp)) { GenreMeasureButton(42, false) {} }
    }
}

package com.polyforms.boukin.features.genre.components.pages

import com.polyforms.boukin.shared.platform.PullToRefreshSurface
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.AwardWinner
import com.polyforms.boukin.features.discover.Suggestion
import com.polyforms.boukin.features.genre.GenreContent
import com.polyforms.boukin.features.genre.GenreFixtures
import com.polyforms.boukin.features.genre.components.organisms.PendingChartCard
import com.polyforms.boukin.features.home.components.organisms.PosterRow
import com.polyforms.boukin.features.home.components.organisms.PosterRowItem
import com.polyforms.boukin.features.news.NewsCard
import com.polyforms.boukin.features.news.NewsWishes
import com.polyforms.boukin.features.news.components.organisms.DarkCards
import com.polyforms.boukin.features.news.components.organisms.NewsShelfHeader
import com.polyforms.boukin.features.news.components.pages.NewsAction
import com.polyforms.boukin.features.news.components.pages.NewsAgendaLead
import com.polyforms.boukin.features.news.components.pages.popularTitle
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.BookQuickAction
import com.polyforms.boukin.shared.book.CoverBackdrop
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.book.backdropFrame
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.color
import com.polyforms.boukin.shared.keeping
import com.polyforms.boukin.shared.platform.pageEndRoom
import kotlinx.coroutines.launch

/** Everything a genre's page can ask for. */
sealed interface GenreAction {
    data class OpenBook(val book: Book) : GenreAction
    data class Menu(val book: Book, val action: BookQuickAction) : GenreAction

    /** « Pile à lire › »: the pile narrowed to the genre. */
    data object OpenPile : GenreAction
    data class OpenWinner(val winner: AwardWinner) : GenreAction

    /** A popular book's card, as on Découvrir. */
    data class Popular(val action: NewsAction) : GenreAction
    data object Refresh : GenreAction
}

/**
 * A genre to explore: the reader's own pile in it first, then what its awards crowned, then what
 * readers rate highest, one card under the other. A section is left out when empty, but for the
 * popular books: a page opened to explore says that nothing is there yet. The screen's bar draws the title.
 */
@Composable
fun GenrePage(
    genre: BookGenre,
    content: GenreContent,
    /** What the cards' buttons made of their books. */
    wished: NewsWishes = NewsWishes(),
    isLoading: Boolean,
    errorMessage: String?,
    onAction: suspend (GenreAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: GenreAction) {
        scope.launch { onAction(action) }
    }
    if (content.isEmpty && (content.offers == null || errorMessage != null)) {
        // Nothing on screen yet: on its way, or refused.
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (errorMessage != null && !isLoading) {
                FailureState(L("Genre indisponible"), errorMessage) { onAction(GenreAction.Refresh) }
            } else {
                CircularProgressIndicator()
            }
        }
        return
    }
    PullToRefreshSurface({ onAction(GenreAction.Refresh) }) {
        Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).testTag("genre-page")) {
            GenreBackdrop(content.backdropURL, genre.tint.color(), Modifier.backdropFrame(BackdropHeight))
            Column(
                Modifier.fillMaxWidth().statusBarsPadding().padding(top = 64.dp, bottom = pageEndRoom() + 32.dp),
                verticalArrangement = Arrangement.spacedBy(30.dp),
            ) {
                if (content.pile.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.testTag("genre-pile")) { NewsShelfHeader(L("Pile à lire")) { send(GenreAction.OpenPile) } }
                        PosterRow(
                            content.pile.map { PosterRowItem(it, PosterLabel.of(it, PosterLabel.Context.RECENT)) },
                            onMenu = { book, action -> send(GenreAction.Menu(book, action)) },
                        ) { send(GenreAction.OpenBook(it)) }
                    }
                }
                content.offers?.let { offers ->
                    if (offers.winners.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            NewsShelfHeader(L("Primés"))
                            PosterRow(offers.winners.map { winner -> PosterRowItem(winner.cover, winner.caption) { send(GenreAction.OpenWinner(winner)) } }) {}
                        }
                    }
                    Column {
                        NewsShelfHeader(if (offers.popular.isEmpty()) L("Populaires") else popularTitle())
                        PopularCards(offers.popular, wished) { send(GenreAction.Popular(it)) }
                        if (offers.popular.isEmpty()) PendingChartCard(Modifier.padding(horizontal = 20.dp).padding(top = 12.dp))
                    }
                }
            }
        }
    }
}

/** The cards last drawn, those that left since among them: they fold away where they stood. */
private class DrawnCards {
    var books: List<Suggestion> = emptyList()
}

/** The popular books, one card under the other. */
@Composable
private fun PopularCards(books: List<Suggestion>, wished: NewsWishes, onAction: (NewsAction) -> Unit) {
    val drawn = remember { DrawnCards() }
    val rows = remember(books) {
        val left = drawn.books.filter { old -> books.none { it.id == old.id } }
        books.keeping(left, asIn = drawn.books) { it.id }.also { drawn.books = it }
    }
    DarkCards {
        Column(Modifier.padding(horizontal = 20.dp)) {
            rows.forEach { book ->
                key(book.id) {
                    AnimatedVisibility(books.any { it.id == book.id }, exit = fadeOut() + shrinkVertically()) {
                        val card = NewsCard.Discovery(book)
                        NewsAgendaLead(
                            card,
                            Modifier.padding(top = 12.dp).fillMaxWidth(),
                            isWished = card.key in wished,
                            wishes = wished,
                            namesGenre = false,
                            onAction = onAction,
                        )
                    }
                }
            }
        }
    }
}

private val BackdropHeight = 660.dp

/** The first cover's colours under the title, tinted with the genre's, running up behind the bar and melting into the page. */
@Composable
private fun GenreBackdrop(url: String?, tint: Color, modifier: Modifier) {
    val wash = tint.copy(alpha = if (Boukin.colors.isDark) 0.38f else 0.16f)
    Box(modifier.clearAndSetSemantics {}) {
        CoverBackdrop(url, Modifier.fillMaxSize(), fadeHeight = 320.dp, ground = Boukin.colors.background, tint = lerp(tint, Color.Black, 0.4f))
        Box(
            Modifier
                .fillMaxSize()
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                .drawWithContent {
                    drawRect(wash)
                    drawRect(Brush.verticalGradient(0.35f to Color.Black, 0.935f to Color.Transparent), blendMode = BlendMode.DstIn)
                },
        )
    }
}

@Preview(showBackground = true, heightDp = 1100)
@Composable
private fun GenrePagePreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black)) { GenrePage(BookGenre.SCIENCE_FICTION, GenreFixtures.content, isLoading = false, errorMessage = null) {} }
}

@Preview(showBackground = true, heightDp = 700)
@Composable
private fun GenrePagePileOnlyPreview() = PreviewSurface {
    GenrePage(BookGenre.POETRY, GenreFixtures.pileOnly, isLoading = false, errorMessage = null) {}
}

@Preview(showBackground = true, heightDp = 500)
@Composable
private fun GenrePageFailedPreview() = PreviewSurface {
    GenrePage(BookGenre.POETRY, GenreContent(), isLoading = false, errorMessage = "Le réseau est indisponible.") {}
}

package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.features.home.HomeFixtures
import com.polyforms.shiori.features.home.components.pages.ReadingFigures
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.book.CoverBackdrop
import com.polyforms.shiori.shared.book.PosterCover
import com.polyforms.shiori.shared.components.organisms.BookCover
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.color
import com.polyforms.shiori.shared.components.styles.plainClickable
import kotlin.math.abs

/**
 * The selected genre opens out into its last few covers. The other genres stay in reading order,
 * with the colours of the statistics rail. [topRoom] is the bar's height: the backdrop runs under it.
 */
@Composable
fun GenreHighlights(
    shares: List<GenreInsights.Share>,
    books: Map<BookGenre, List<Book>>,
    figures: ReadingFigures,
    topRoom: androidx.compose.ui.unit.Dp = 0.dp,
) {
    if (shares.isEmpty()) return
    var selection by remember { mutableStateOf<BookGenre?>(null) }
    val selected = shares.indexOfFirst { it.genre == selection }.takeIf { it >= 0 } ?: 0
    val current = shares[selected]
    fun step(delta: Int) {
        if (shares.size > 1) selection = shares[(selected + delta + shares.size) % shares.size].genre
    }
    Box(Modifier.fillMaxWidth()) {
        Crossfade(current.genre, Modifier.matchParentSize(), animationSpec = tween(320), label = "genre-backdrop") { genre ->
            val share = shares.firstOrNull { it.genre == genre } ?: current
            CoverBackdrop(
                covers(share, books).first().coverURL,
                Modifier.fillMaxSize(),
                fadeHeight = if (shares.size > 1) 180.dp else 90.dp,
                ground = Color.Black,
                tint = genre.tint.color().copy(alpha = 0.55f),
            )
        }
        Column(Modifier.padding(top = topRoom)) {
            Hero(current, books, figures, onStep = ::step)
            if (shares.size > 1) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    itemsIndexed(shares, key = { _, share -> share.genre.name }) { rank, share ->
                        if (share.genre != current.genre) {
                            GenrePoster(share, rank, books, figures) { selection = share.genre }
                        }
                    }
                }
            }
        }
    }
}

/** The covers drawn for a genre: its last ones with a photo, five at most, else a stand-in. */
private fun covers(share: GenreInsights.Share, books: Map<BookGenre, List<Book>>): List<Book> {
    val shelf = books[share.genre].orEmpty()
    val photos = shelf.filter { it.coverURL != null }.take(minOf(5, share.count))
    if (photos.isNotEmpty()) return photos
    return listOf(shelf.firstOrNull() ?: Book(id = "genre-${share.genre.name}", title = share.genre.label, authors = emptyList(), status = ReadingStatus.READ))
}

private fun spoken(share: GenreInsights.Share, figures: ReadingFigures): String =
    if (figures.percentages) figures.display(share.count) else if (share.count == 1) L("1 livre") else L("%lld livres", share.count)

private val HeroShadow = Shadow(Color.Black.copy(alpha = 0.4f), Offset.Zero, 10f)

@Composable
private fun Hero(share: GenreInsights.Share, books: Map<BookGenre, List<Book>>, figures: ReadingFigures, onStep: (Int) -> Unit) {
    var drag by remember { mutableFloatStateOf(0f) }
    BoxWithConstraints(
        Modifier
            .fillMaxWidth()
            .height(160.dp)
            .pointerInput(Unit) {
                detectHorizontalDragGestures(
                    onDragStart = { drag = 0f },
                    onDragEnd = { if (abs(drag) > 36.dp.toPx()) onStep(if (drag < 0) 1 else -1) },
                    onHorizontalDrag = { change, amount ->
                        change.consume()
                        drag += amount
                    },
                )
            }
            .clearAndSetSemantics {
                contentDescription = share.genre.label
                stateDescription = spoken(share, figures)
                customActions = listOf(
                    CustomAccessibilityAction(L("Suivant")) { onStep(1); true },
                    CustomAccessibilityAction(L("Précédent")) { onStep(-1); true },
                )
            },
    ) {
        val width = maxWidth
        Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.padding(start = 20.dp).width(width * 0.45f - 20.dp)) {
                Text(
                    figures.display(share.count),
                    style = Shiori.type.largeTitle.copy(fontSize = if (figures.percentages) 52.sp else 64.sp, lineHeight = 70.sp, fontWeight = FontWeight.Black, shadow = HeroShadow),
                    color = Color.White,
                    maxLines = 1,
                    softWrap = false,
                )
                Text(
                    share.genre.label,
                    style = Shiori.type.title2.copy(shadow = HeroShadow),
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Crossfade(share.genre, Modifier.weight(1f).fillMaxSize(), animationSpec = tween(320), label = "genre-fan") { genre ->
                val shown = covers(GenreInsights.Share(genre, share.count), books)
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Fan(shown, minOf(87.dp, width * 0.22f))
                }
            }
        }
    }
}

/** The newest cover in front, older ones alternating right and left behind it. */
@Composable
private fun Fan(covers: List<Book>, width: androidx.compose.ui.unit.Dp) {
    Box(contentAlignment = Alignment.Center) {
        covers.forEachIndexed { index, book ->
            val position = fanOffset(index, covers.size)
            BookCover(
                book,
                width,
                Modifier
                    .zIndex(-index.toFloat())
                    .graphicsLayer {
                        val scale = 1f - abs(position) * 0.09f
                        scaleX = scale
                        scaleY = scale
                        rotationZ = position * 8f
                        translationX = position * width.toPx() * 0.49f
                        translationY = (abs(position) * 7f - 7f).dp.toPx()
                        shadowElevation = 8.dp.toPx()
                        shape = RoundedCornerShape(6.dp)
                    },
                showsFormatBadge = false,
                cornerRadius = 6.dp,
                isBound = true,
            )
        }
    }
}

private fun fanOffset(index: Int, count: Int): Float {
    val side = if (index % 2 == 0) 1f else -1f
    return if (count % 2 == 0) ((index / 2) + 0.5f) * side else ((index + 1) / 2).toFloat() * side
}

/** Another genre, as a poster of its last cover: its figure large in the blur of the foot, a dot of its rail colour beside its name. */
@Composable
private fun GenrePoster(share: GenreInsights.Share, rank: Int, books: Map<BookGenre, List<Book>>, figures: ReadingFigures, onChoose: () -> Unit) {
    val palette = DashboardPalette.genres
    val color = if (rank < palette.size) palette[rank] else DashboardPalette.others
    val title = if (share.genre == BookGenre.HISTORICAL_FICTION) share.genre.shortLabel else share.genre.label
    val shadow = Shadow(Color.Black.copy(alpha = 0.65f), Offset.Zero, 8f)
    val shape = RoundedCornerShape(13.dp)
    Box(
        Modifier
            .width(108.dp)
            .height(139.dp)
            .clip(shape)
            .border(0.5.dp, Color.White.copy(alpha = 0.16f), shape)
            .plainClickable(onClick = onChoose)
            .semantics(mergeDescendants = true) {
                contentDescription = share.genre.label
                stateDescription = spoken(share, figures)
            },
    ) {
        Box(Modifier.align(Alignment.BottomCenter)) {
            PosterCover(covers(share, books).first(), "", width = 108.dp, showsEditionTags = false, meltsFoot = true, corner = 0.dp)
        }
        Column(Modifier.align(Alignment.BottomStart).padding(9.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                figures.display(share.count),
                style = Shiori.type.title.copy(fontSize = 30.sp, lineHeight = 34.sp, fontWeight = FontWeight.Black, shadow = shadow),
                color = Color.White,
                maxLines = 1,
                softWrap = false,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(6.dp).background(color, CircleShape))
                Text(
                    title,
                    style = Shiori.type.footnote.copy(fontWeight = FontWeight.SemiBold, shadow = shadow),
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun GenreHighlightsPreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black)) {
        GenreHighlights(
            DebugFixtures.genreInsights.shares,
            HomeFixtures.readingYears.flatMap { it.books }.groupBy { it.genre ?: BookGenre.OTHER },
            ReadingFigures(total = 42),
        )
    }
}

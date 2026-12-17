package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.features.home.components.pages.ReadingFigures
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.organisms.BookCover
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private val TileHeight = 137.dp

/**
 * The formats read as tiles, two by row, the widest alternating sides. Each takes its art from the
 * format's leading genre, falling back to another book of that format.
 */
@Composable
fun FormatsCard(formats: List<GenreInsights.FormatShare>, books: Map<BookFormat, List<Book>>, figures: ReadingFigures) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for (start in formats.indices step 2) {
            if (start + 1 == formats.size) {
                FormatTile(formats[start], books, figures, Modifier.fillMaxWidth())
            } else {
                val wide = if (start == 0) 0.59f else 0.41f
                Row(Modifier.fillMaxWidth().height(TileHeight), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    FormatTile(formats[start], books, figures, Modifier.weight(wide))
                    FormatTile(formats[start + 1], books, figures, Modifier.weight(1f - wide))
                }
            }
        }
    }
}

/** A format's colour: its tile's ground. */
private val BookFormat.tileColor: Color
    get() = when (this) {
        BookFormat.BOOK -> Color(0.18f, 0.41f, 0.72f)
        BookFormat.AUDIOBOOK -> Color(0.84f, 0.36f, 0.12f)
        BookFormat.BANDE_DESSINEE -> Color(0.52f, 0.2f, 0.8f)
        BookFormat.COMIC -> Color(1f, 0.23f, 0.19f)
        BookFormat.MANGA -> Color(0.68f, 0.24f, 0.44f)
    }

@Composable
private fun FormatTile(share: GenreInsights.FormatShare, books: Map<BookFormat, List<Book>>, figures: ReadingFigures, modifier: Modifier) {
    val color = share.format.tileColor
    val shape = RoundedCornerShape(21.dp)
    val shadow = Shadow(Color.Black.copy(alpha = 0.45f), Offset.Zero, 10f)
    BoxWithConstraints(
        modifier
            .height(TileHeight)
            .clip(shape)
            .background(Brush.linearGradient(listOf(color.copy(alpha = 0.52f), color, color.copy(alpha = 0.78f))))
            .border(1.dp, Color.White.copy(alpha = 0.12f), shape)
            .semantics(mergeDescendants = true) {
                share.topGenre?.let { contentDescription = "${share.format.label}, ${figures.display(share.count)}, ${L("Surtout %@", it.label)}" }
            },
    ) {
        Artwork(share, books, figures, maxWidth)
        Column(Modifier.fillMaxSize().padding(15.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Symbol(share.format.symbol), null, Modifier.size(16.dp), tint = Color.White)
                Text(share.format.label, style = Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = Color.White, maxLines = 1)
            }
            Spacer(Modifier.weight(1f))
            Box {
                // A dark glow behind a percentage or a large total, which the covers may sit behind.
                if (figures.percentages || share.count >= 100) {
                    Box(Modifier.matchParentSize().blur(10.dp).background(Color.Black.copy(alpha = 0.4f)))
                }
                Text(
                    figures.display(share.count),
                    style = Shiori.type.largeTitle.copy(fontSize = if (figures.percentages) 30.sp else 40.sp, lineHeight = 44.sp, fontWeight = FontWeight.Black, shadow = shadow),
                    color = Color.White,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

/** Its art at the bottom trailing corner: a waveform for a recording, else its covers over the format's pattern. */
@Composable
private fun Artwork(share: GenreInsights.FormatShare, books: Map<BookFormat, List<Book>>, figures: ReadingFigures, width: Dp) {
    val format = share.format
    if (format == BookFormat.AUDIOBOOK) {
        val bar = lerp(Color.Yellow, Color.White, 0.58f)
        Canvas(Modifier.fillMaxSize()) {
            for (index in 0 until 28) {
                val i = index.toDouble()
                val height = (8 + abs(sin(i * 0.72) * cos(i * 0.19)) * 66).dp.toPx()
                drawRoundRect(
                    bar.copy(alpha = (i / 30).toFloat()),
                    topLeft = Offset(size.width * index / 28, (size.height - height) / 2 + 5.dp.toPx()),
                    size = Size(size.width / 46, height),
                    cornerRadius = CornerRadius(2.dp.toPx()),
                )
            }
        }
        return
    }
    val covers = artworkBooks(share, books)
    // The leading side kept for the figure, and the rotated top corner below the label, whichever
    // format takes the narrow tile.
    val reserved = if (figures.percentages || share.count >= 10) 78.dp else 54.dp
    val coverWidth = min(80f, max(52f, (width - reserved).value)).dp
    val spread = min(35f, (width - reserved - coverWidth - 5.dp).value)
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomEnd) {
        if (format != BookFormat.BOOK) Pattern(format)
        if (covers.isEmpty()) {
            Icon(
                Symbol(format.symbol),
                null,
                Modifier.size(coverWidth).graphicsLayer {
                    rotationZ = 15f
                    translationX = 10.dp.toPx()
                    translationY = 5.dp.toPx()
                    alpha = 0.17f
                },
                tint = Color.White,
            )
        }
        val drop = max(8f, coverWidth.value * 1.5f - 85f)
        covers.forEachIndexed { index, book ->
            val front = index == 0
            if (front || spread > 15) {
                BookCover(
                    book,
                    coverWidth,
                    Modifier
                        .zIndex(if (front) 1f else 0f)
                        .graphicsLayer {
                            rotationZ = if (front) 15f else -5f
                            translationX = (if (front) 4f else -spread).dp.toPx()
                            translationY = (drop + if (front) 0f else 10f).dp.toPx()
                            shadowElevation = 7.dp.toPx()
                        },
                    showsFormatBadge = false,
                )
            }
        }
    }
}

private fun artworkBooks(share: GenreInsights.FormatShare, books: Map<BookFormat, List<Book>>): List<Book> {
    val shelf = books[share.format].orEmpty()
    val photos = shelf.filter { it.coverURL != null }
    val pool = photos.ifEmpty { shelf }
    val leading = pool.filter { it.genre == share.topGenre }
    val others = pool.filter { it.genre != share.topGenre }
    return (leading + others).take(if (share.format == BookFormat.BOOK) 2 else 1)
}

/** Speed lines for a manga, halftone dots for the others, fading in from the leading edge. */
@Composable
private fun Pattern(format: BookFormat) {
    Canvas(Modifier.fillMaxSize().graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }) {
        if (format == BookFormat.MANGA) {
            translate(size.width / 3, size.height * 0.75f) {
                for (ray in 0 until 30) {
                    rotate(12f * ray, pivot = Offset.Zero) {
                        val path = Path().apply {
                            moveTo(0f, 0f)
                            lineTo(size.width * 2, 0f)
                            lineTo(size.width * 2, 5.dp.toPx())
                            close()
                        }
                        drawPath(path, Color.White.copy(alpha = 0.24f))
                    }
                }
            }
        } else {
            val step = 7.dp.toPx()
            val dot = 1.5.dp.toPx()
            var x = 0f
            while (x < size.width) {
                var y = 0f
                while (y < size.height) {
                    drawCircle(Color.White.copy(alpha = 0.38f), dot, Offset(x + dot, y + dot))
                    y += step
                }
                x += step
            }
        }
        drawRect(Brush.horizontalGradient(listOf(Color.Transparent, Color.White)), blendMode = BlendMode.DstIn)
    }
}

@Preview(showBackground = true)
@Composable
private fun FormatsCardPreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black).padding(20.dp)) {
        FormatsCard(DebugFixtures.genreInsights.formats, emptyMap(), ReadingFigures(total = 42))
    }
}

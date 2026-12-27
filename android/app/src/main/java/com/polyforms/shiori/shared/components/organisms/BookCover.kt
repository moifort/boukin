package com.polyforms.shiori.shared.components.organisms

import androidx.compose.foundation.background
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.CoverImage
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.COVER_TAG_HEIGHT
import com.polyforms.shiori.shared.components.atoms.OutlinedTag
import com.polyforms.shiori.shared.components.atoms.SizedForCover
import com.polyforms.shiori.shared.components.styles.Shiori
import kotlin.math.max
import kotlin.math.min
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Row
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

/** A hue drawn from the title, stable across launches: the placeholder's colour. */
private val Book.coverHue: Float
    get() {
        var hash = 5381UL
        for (scalar in title.codePoints()) hash = hash * 33UL + scalar.toULong()
        return (hash % 360UL).toFloat()
    }

val Book.coverTint: Color get() = Color.hsv(coverHue, 0.45f, 0.55f)

/** The same hue, deeper: the far corner of the stand-in's gradient. */
val Book.coverTintDeep: Color get() = Color.hsv(coverHue, 0.5f, 0.4f)

fun Book.coverGround(dark: Boolean): Color {
    val hue = (coverHue + 30f) % 360f
    return if (dark) Color.hsv(hue, 0.5f, 0.3f) else Color.hsv(hue, 0.42f, 0.42f)
}

/**
 * A book's cover at a width, 2:3, rounded in proportion; the typographic placeholder when there
 * is no cover or it fails to load. A recording wears its "Audio" tag in the top corner, never an
 * icon; a hero turns it off, its details carry it. The placeholder's sizes are measured ([CoverPrint]) so no word is ever split across two lines, and a cover too small for
 * a legible title carries the title's initial instead.
 */
@Composable
fun BookCover(
    book: Book,
    width: Dp = 56.dp,
    modifier: Modifier = Modifier,
    showsAudioTag: Boolean = true,
    coverOpacity: Float = 1f,
    minHeight: Dp? = null,
    cornerRadius: Dp? = null,
    showsPlaceholderAuthor: Boolean = true,
    isBound: Boolean = false,
    /**
     * The bands of the stand-in something else covers, as a friend's pill across a poster's top and
     * its line at the foot. Set, the title and the author move to the free band between them,
     * centred, the author dropped when it does not fit; null keeps the title at the top.
     */
    placeholderBand: PlaceholderBand? = null,
    /** How far down from the top the stand-in's print must start, where a poster wears its tags in the corner. */
    placeholderHeadInset: Dp = 0.dp,
    /** How far up from the foot the stand-in's print must stop, where a poster melts into its blur under its own line. */
    placeholderFootInset: Dp = 0.dp,
) {
    val height = max(width.value * 1.5f, minHeight?.value ?: 0f).dp
    val radius = cornerRadius ?: (width * if (isBound) 0.02f else 0.07f)
    val shape = RoundedCornerShape(radius)
    val colors = Shiori.colors
    val wearsAudioTag = showsAudioTag && book.format == BookFormat.AUDIOBOOK
    // Smaller on a row's thumbnail, which the tag would cross from edge to edge.
    val tagScale = min(1f, width.value / 64f)
    val tagMargin = if (width < 64.dp) 3.dp else 6.dp
    // The stand-in's title starts under the tag, which would hide its first word.
    val tagFoot = if (wearsAudioTag) tagMargin + COVER_TAG_HEIGHT * tagScale + 2.dp else 0.dp
    val headInset = maxOf(width * 0.12f, placeholderHeadInset, tagFoot)
    Box(modifier.size(width, height)) {
        Box(
            Modifier
                .fillMaxSize()
                .graphicsLayer { alpha = coverOpacity }
                .clip(shape)
                .border(0.5.dp, colors.separator, shape),
        ) {
            val url = book.coverURL
            if (url != null) {
                CoverImage(
                    url,
                    Modifier.fillMaxSize(),
                    loading = { Box(Modifier.fillMaxSize().background(colors.quaternaryLabel)) },
                    fallback = { CoverPlaceholder(book, width, showsPlaceholderAuthor, placeholderBand, headInset, placeholderFootInset) },
                )
            } else {
                CoverPlaceholder(book, width, showsPlaceholderAuthor, placeholderBand, headInset, placeholderFootInset)
            }
            if (isBound) BindingRelief()
        }
        if (wearsAudioTag) {
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .padding(tagMargin)
                    .graphicsLayer { scaleX = tagScale; scaleY = tagScale; transformOrigin = TransformOrigin(1f, 0f) },
            ) {
                SizedForCover { OutlinedTag(L("Audio")) }
            }
        }
    }
}

/** The top and bottom of a stand-in that something else covers. */
data class PlaceholderBand(val top: Dp, val bottom: Dp)

/**
 * How the stand-in sets its print. Sizes are measured with the font the cover draws, never
 * estimated: a title takes the largest size at which its widest word fits on one line, capped by
 * its length, so no word is ever broken across two lines. Japanese, Chinese and Korean break
 * between any two characters, as a printed book does. Where the title would fall under the smallest
 * legible size, or the cover is a thumbnail, there is no title at all, only its initial.
 */
object CoverPrint {
    /** A cover this narrow or narrower (dp) carries the initial alone. */
    const val THUMBNAIL_WIDTH = 40f

    /** The smallest title size still read on a cover. */
    const val SMALLEST_TITLE = 7f

    /** The smallest author size; under it the author line is left out. */
    const val SMALLEST_AUTHOR = 6.5f

    /** The share of the width the print may take: the side margins are 8 % each, less a sliver for rounding. */
    fun printWidth(width: Float): Float = width * 0.84f * 0.97f

    /** The title's size, or null when the cover carries its initial instead. [widest] measures the widest unit at a size. */
    fun titleSize(title: String, width: Float, widest: (Float) -> Float): Float? {
        if (width <= THUMBNAIL_WIDTH) return null
        val byLength = width * min(0.22f, max(0.155f, 0.22f - 0.0046f * title.length))
        val size = fittingSize(units(title).isEmpty(), printWidth(width), byLength, widest)
        return size.takeIf { it >= SMALLEST_TITLE }
    }

    /** The author's size, or null when the line would not be legible. */
    fun authorSize(author: String, width: Float, widest: (Float) -> Float): Float? {
        if (author.isEmpty()) return null
        val byLength = width * min(0.13f, max(0.105f, 0.13f - 0.001f * author.length))
        val size = fittingSize(units(author).isEmpty(), printWidth(width), byLength, widest)
        return size.takeIf { it >= SMALLEST_AUTHOR }
    }

    /** The first letter or figure of the title, in capitals. */
    fun initial(title: String): String {
        val letter = title.firstOrNull { it.isLetterOrDigit() } ?: title.firstOrNull() ?: ' '
        return letter.toString().uppercase()
    }

    /**
     * The largest size, up to [ceiling], at which the widest unbreakable run fits [target]. Measured
     * at the size itself: a serif's width is not proportional across sizes, so one measure scaled
     * down is not enough.
     */
    fun fittingSize(empty: Boolean, target: Float, ceiling: Float, widest: (Float) -> Float): Float {
        if (empty) return ceiling
        var size = ceiling
        repeat(6) {
            val measured = widest(size)
            if (measured <= target) return size
            size *= target / measured
        }
        return size * 0.97f
    }

    /** The runs a line may not break inside: words, cut after a hyphen as the layout does, and each character of a CJK script on its own. */
    fun units(text: String): List<String> = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.flatMap { word ->
        if (word.codePoints().anyMatch(::isIdeographic)) {
            word.codePoints().toArray().map { String(Character.toChars(it)) }
        } else {
            val pieces = mutableListOf<String>()
            val current = StringBuilder()
            for (character in word) {
                current.append(character)
                if (character == '-') {
                    pieces += current.toString()
                    current.clear()
                }
            }
            if (current.isNotEmpty()) pieces += current.toString()
            pieces
        }
    }

    private fun isIdeographic(scalar: Int): Boolean =
        scalar in 0x3040..0x30FF || scalar in 0x3400..0x9FFF || scalar in 0xAC00..0xD7AF || scalar in 0xF900..0xFAFF || scalar in 0x20000..0x2FFFF
}

@Composable
private fun CoverPlaceholder(book: Book, width: Dp, showsAuthor: Boolean, band: PlaceholderBand?, headInset: Dp, footInset: Dp) {
    val authorLine = book.authors.joinToString(", ")
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    fun widest(text: String, weight: FontWeight): (Float) -> Float = { size ->
        val style = TextStyle(fontSize = with(density) { size.dp.toSp() }, fontWeight = weight, fontFamily = FontFamily.Serif)
        CoverPrint.units(text).maxOfOrNull { measurer.measure(it, style, softWrap = false, maxLines = 1).size.width / density.density } ?: 0f
    }
    val titleSize = remember(book.title, width, density) { CoverPrint.titleSize(book.title, width.value, widest(book.title, FontWeight.SemiBold)) }
    val authorSize = remember(authorLine, width, density) { CoverPrint.authorSize(authorLine, width.value, widest(authorLine, FontWeight.Bold)) }
    Box(
        // Opaque from corner to corner: a ground that faded out let a light page show through the cover.
        Modifier.fillMaxSize().background(Brush.linearGradient(listOf(book.coverTint, book.coverTintDeep))),
        contentAlignment = Alignment.Center,
    ) {
        if (titleSize == null) {
            // Where a title would be too small to read, the cover carries its initial alone, as large as a monogram.
            Text(
                CoverPrint.initial(book.title),
                style = TextStyle(
                    fontSize = with(density) { (width * 0.5f).toSp() },
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Serif,
                    color = Color.White,
                    shadow = Shadow(Color.Black.copy(alpha = 0.25f), Offset(0f, 0.5f), 1f),
                ),
            )
            return@Box
        }
        val titleSp = with(density) { titleSize.dp.toSp() }
        val titleStyle = TextStyle(fontSize = titleSp, fontWeight = FontWeight.SemiBold, fontFamily = FontFamily.Serif, color = Color.White, lineHeight = titleSp * 1.1f)
        val authorStyle = TextStyle(
            fontSize = with(density) { (authorSize ?: 0f).dp.toSp() },
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Serif,
            color = Color.White,
            shadow = Shadow(Color.Black.copy(alpha = 0.3f), Offset(0f, 1f), 2f),
        )
        val author = authorLine.takeIf { showsAuthor && authorSize != null }.orEmpty()
        if (band != null) {
            BandPrint(book.title, author, titleStyle, authorStyle, width, band)
        } else Column(
            Modifier.fillMaxSize()
                .padding(horizontal = width * 0.08f)
                .padding(top = headInset, bottom = maxOf(width * 0.12f, footInset)),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(width * 0.06f),
        ) {
            Text(
                book.title,
                style = titleStyle,
                textAlign = TextAlign.Center,
                maxLines = 8,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.weight(1f))
            if (author.isNotEmpty()) {
                Text(
                    author,
                    style = authorStyle,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/**
 * The print in a band left free: the title, then the author under it when the band holds both, as
 * on a title page.
 */
@Composable
private fun BandPrint(title: String, author: String, titleStyle: TextStyle, authorStyle: TextStyle, width: Dp, band: PlaceholderBand) {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    BoxWithConstraints(
        Modifier.fillMaxSize().padding(top = band.top, bottom = band.bottom).padding(horizontal = width * 0.08f),
        contentAlignment = Alignment.Center,
    ) {
        val spacing = width * 0.06f
        val fitsAuthor = author.isNotEmpty() && with(density) {
            val textWidth = constraints.maxWidth
            val titleHeight = measurer.measure(title, titleStyle, maxLines = 3, constraints = Constraints(maxWidth = textWidth)).size.height
            val authorHeight = measurer.measure(author, authorStyle, maxLines = 2, constraints = Constraints(maxWidth = textWidth)).size.height
            titleHeight + spacing.roundToPx() + authorHeight <= constraints.maxHeight
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(spacing)) {
            Text(title, style = titleStyle, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (fitsAuthor) Text(author, style = authorStyle, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** The hinge pressed into a paperback's front board, at its left edge. */
@Composable
private fun BindingRelief() {
    Box(
        Modifier.fillMaxSize().background(
            Brush.horizontalGradient(
                0f to Color.Black.copy(alpha = 0.42f),
                0.012f to Color.Black.copy(alpha = 0.12f),
                0.022f to Color.White.copy(alpha = 0.28f),
                0.036f to Color.White.copy(alpha = 0.06f),
                0.05f to Color.Black.copy(alpha = 0.26f),
                0.075f to Color.Black.copy(alpha = 0.06f),
                0.11f to Color.White.copy(alpha = 0.08f),
                0.3f to Color.Transparent,
                0.94f to Color.Transparent,
                1f to Color.Black.copy(alpha = 0.12f),
            ),
        ),
    )
}

@Preview(showBackground = true)
@Composable
private fun BookCoverPreview() = PreviewSurface {
    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        BookCover(DebugFixtures.reading[0])
        BookCover(DebugFixtures.reading[1])
        BookCover(DebugFixtures.reading[0].copy(coverURL = null))
    }
}

@Preview(showBackground = true)
@Composable
private fun BookCoverUnderPillPreview() = PreviewSurface {
    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        BookCover(DebugFixtures.reading[0].copy(coverURL = null), 102.dp, placeholderBand = PlaceholderBand(34.dp, 34.dp))
        BookCover(DebugFixtures.reading[1].copy(coverURL = null), 102.dp, placeholderBand = PlaceholderBand(34.dp, 10.dp))
    }
}

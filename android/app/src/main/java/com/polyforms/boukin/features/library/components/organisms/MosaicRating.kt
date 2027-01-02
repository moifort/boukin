package com.polyforms.boukin.features.library.components.organisms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.components.atoms.RatingStars
import com.polyforms.boukin.shared.components.LocalCoverGridSize
import com.polyforms.boukin.shared.components.organisms.BookCover
import com.polyforms.boukin.shared.components.organisms.CoverFoot
import com.polyforms.boukin.shared.components.styles.Symbol

/**
 * What a cover's foot says in the mosaic: how far a book under way has got, "60%", even one read
 * before and rated; else a white heart for a favourite, else its stars. Nothing on a book not rated
 * yet, nor on one under way whose progress nobody knows: never a "0%" that is not true.
 */
sealed interface LibraryMosaicFoot {
    data class Progress(val label: String) : LibraryMosaicFoot
    data object Favorite : LibraryMosaicFoot
    data class Stars(val rating: Double) : LibraryMosaicFoot

    companion object {
        fun of(book: Book): LibraryMosaicFoot? {
            book.progressUnderWayLabel?.let { return Progress(it) }
            if (book.status == ReadingStatus.READING) return null
            if (book.favorite) return Favorite
            return book.shownRating?.let { Stars(it) }
        }
    }
}

/** A cover's foot: its progress, heart or stars, in white on a blur of the cover. Shared by "Livres" and the enlarged year of the statistics. */
@Composable
fun MosaicRating(
    book: Book,
    modifier: Modifier = Modifier,
    /** Over a cover drawn in black and white. */
    isGreyed: Boolean = false,
) {
    val foot = LibraryMosaicFoot.of(book) ?: return
    // Five stars must hold across the cover, whatever its size: the text size never grows them, the grid does.
    val density = LocalDensity.current
    val scale = LocalCoverGridSize.current.footScale
    CompositionLocalProvider(LocalDensity provides Density(density.density, minOf(density.fontScale, 1f))) {
        val size = with(LocalDensity.current) { (10.sp * scale).toDp() }
        CoverFoot(book, modifier, isGreyed) {
            when (foot) {
                is LibraryMosaicFoot.Progress -> Text(
                    foot.label,
                    color = Color.White,
                    fontSize = 10.sp * scale,
                    fontWeight = FontWeight.SemiBold,
                    style = TextStyle(fontFeatureSettings = "tnum"),
                )
                LibraryMosaicFoot.Favorite ->
                    Icon(Symbol("heart.fill"), L("Coup de cœur"), Modifier.size(size), tint = Color.White)
                is LibraryMosaicFoot.Stars ->
                    RatingStars(foot.rating, size = size * 0.8f, monochrome = true, tint = Color.White)
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun MosaicRatingPreview() = PreviewSurface {
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        DebugFixtures.reading.take(4).forEach { book ->
            Box(Modifier.width(70.dp)) {
                BookCover(book.copy(status = ReadingStatus.READ, rating = 4.0), 70.dp, showsAudioTag = false, cornerRadius = 4.dp)
                MosaicRating(book.copy(status = ReadingStatus.READ, rating = 4.0), Modifier.align(Alignment.BottomCenter))
            }
        }
    }
}

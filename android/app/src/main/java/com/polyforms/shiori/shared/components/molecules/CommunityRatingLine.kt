package com.polyforms.shiori.shared.components.molecules

import com.polyforms.shiori.R
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.*
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.*
import com.polyforms.shiori.shared.components.atoms.RatingStars
import com.polyforms.shiori.shared.components.styles.Shiori
import kotlin.math.roundToInt

val LocalCommunityRating = staticCompositionLocalOf<(suspend (Book) -> CommunityRating?)?> { null }

@Composable
fun CommunityRatingLine(book: Book) {
    val source = LocalCommunityRating.current
    val rating by key(book.id, book.title, book.authors.firstOrNull(), book.language, book.format, source) {
        produceState(book.communityRating, book.communityRating) {
            value = book.communityRating ?: source?.invoke(book)
        }
    }
    rating?.let {
        val average = "%.1f".format(it.stars)
        val label = L("Note des lecteurs : %@ sur 5, %lld notes", average, it.count)
        Row(Modifier.clearAndSetSemantics {
            contentDescription = label
            it.source?.let { source -> stateDescription = source.label }
        },
            horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
            it.source?.let { source -> SourceLogo(source) }
            RatingStars((it.stars * 2).roundToInt() / 2.0, monochrome = true)
            Text("$average (${it.countLabel})", style = Shiori.type.caption, color = Shiori.colors.secondaryLabel)
        }
    }
}

/** The mark of whose readers rated the book, in the text's colour and growing with it. */
@Composable
private fun SourceLogo(source: CommunityRating.Source) {
    val side = with(LocalDensity.current) { 14.sp.toDp() }
    val point = side / 14
    val tint = Shiori.colors.secondaryLabel
    when (source) {
        CommunityRating.Source.GOODREADS -> Icon(painterResource(R.drawable.goodreads_badge), null, Modifier.size(side), tint = tint)
        // Audible's glyph is as wide as its square file but 15 of its 24 units high: the file overflows the frame above and below, where it is empty.
        CommunityRating.Source.AUDIBLE -> Box(Modifier.size(point * 15, point * 10), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.logo_audible), null, Modifier.requiredSize(point * 15), tint = tint)
        }
        // The smile alone: low, as under its own name.
        CommunityRating.Source.AMAZON -> Icon(painterResource(R.drawable.amazon_logo), null, Modifier.offset(y = point * 1.5f).size(point * 15, point * 5), tint = tint)
    }
}

@Preview
@Composable
private fun RatingPreview() = PreviewSurface {
    Column {
        (CommunityRating.Source.entries + null).forEach { source ->
            CommunityRatingLine(com.polyforms.shiori.DebugFixtures.reading.first().copy(communityRating = CommunityRating(4.7, 3412, source)))
        }
    }
}

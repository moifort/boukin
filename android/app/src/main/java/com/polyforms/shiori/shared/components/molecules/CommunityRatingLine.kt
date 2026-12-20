package com.polyforms.shiori.shared.components.molecules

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
        Row(Modifier.clearAndSetSemantics { contentDescription = label },
            horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
            RatingStars((it.stars * 2).roundToInt() / 2.0, monochrome = true)
            Text("$average (${it.countLabel})", style = Shiori.type.caption, color = Shiori.colors.secondaryLabel)
        }
    }
}

@Preview
@Composable
private fun RatingPreview() = PreviewSurface {
    CommunityRatingLine(com.polyforms.shiori.DebugFixtures.reading.first().copy(communityRating = CommunityRating(4.7, 3412)))
}

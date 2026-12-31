package com.polyforms.shiori.features.scan.components.organisms

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.book.BookFixtures
import com.polyforms.shiori.features.library.LibraryDestination
import com.polyforms.shiori.features.scan.OwnedCopyFate
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.features.wishlist.cover
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookMedium
import com.polyforms.shiori.shared.DateText
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.atoms.RatingStars
import com.polyforms.shiori.shared.components.organisms.BookCover
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.glass
import com.polyforms.shiori.shared.components.styles.heroInk
import com.polyforms.shiori.shared.components.styles.pressEffect
import java.time.Instant
import java.time.LocalDate

/** What the reader keeps already of a scanned book. */
sealed interface Held {
    /** Their copy, and what adding the scanned book does with it. */
    data class Copy(val book: Book, val fate: OwnedCopyFate) : Held
    data class Wanted(val entry: WishlistEntry) : Held

    /** The same card from one answer to the next. */
    val id: String
        get() = when (this) {
            is Copy -> "copy-${book.id}"
            is Wanted -> entry.id
        }

    /** The page the card opens. */
    val page: LibraryDestination
        get() = when (this) {
            is Copy -> LibraryDestination.BookPage(book)
            is Wanted -> when (entry) {
                is WishlistEntry.OfWish -> LibraryDestination.WishPage(entry.wish)
                is WishlistEntry.OfEdition -> LibraryDestination.EditionPage(entry.edition)
            }
        }
}

/**
 * Under a scanned book's identity, what the reader keeps of it already: their copy or their wish, with
 * its own cover, since when, and the way to its page. On the hero's colours, so it is seen before
 * "Ajouter".
 */
@Composable
fun HeldCard(held: Held, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val shape = RoundedCornerShape(18.dp)
    val secondary = heroInk(0.75f)
    val style = Shiori.type.subheadline
    val cover = when (held) {
        is Held.Copy -> held.book
        is Held.Wanted -> held.entry.cover
    }
    Row(
        Modifier
            .testTag(if (held is Held.Copy) "review-owned-copy" else "review-wanted")
            .fillMaxWidth()
            .pressEffect(pressed, depth = 0.97f)
            .glass(shape)
            .clip(shape)
            .clickable(interaction, indication = null, role = Role.Button, onClick = onClick)
            .padding(start = 11.dp, top = 11.dp, end = 14.dp, bottom = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        BookCover(cover, 50.dp, Modifier.clearAndSetSemantics {}, showsAudioTag = false)
        Column(Modifier.weight(1f).padding(top = 2.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Symbol(if (held is Held.Copy) "checkmark" else "bookmark.fill"), null, Modifier.size(16.dp), tint = heroInk())
                Text(
                    if (held is Held.Copy) L("Déjà dans votre bibliothèque") else L("Déjà dans vos envies"),
                    style = Shiori.type.headline,
                    color = heroInk(),
                )
            }
            val line = when (held) {
                is Held.Copy -> HeldLine.copy(held.book)
                is Held.Wanted -> HeldLine.wanted(held.entry)
            }
            val rating = (held as? Held.Copy)?.book?.takeIf { it.status == ReadingStatus.READ }?.shownRating
            if (rating != null) {
                // The day goes under the stars once the text is too large for one line.
                FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                    RatingStars(rating, size = 13.dp, monochrome = true)
                    Text("· $line", style = style, color = secondary)
                }
            } else {
                Text(line, style = style, color = secondary)
            }
            (held as? Held.Copy)?.fate?.line?.let { Text(it, style = style, color = secondary) }
        }
        Icon(Symbol("chevron.right"), null, Modifier.align(Alignment.CenterVertically).size(14.dp), tint = secondary)
    }
}

/** What adding the book does with the copy; nothing for a second one, which stays theirs to add. */
private val OwnedCopyFate.line: String?
    get() = when (this) {
        is OwnedCopyFate.Joins -> if (media == listOf(BookMedium.DIGITAL)) L("Le numérique rejoindra cette fiche.") else L("Le papier rejoindra cette fiche.")
        OwnedCopyFate.SameEdition -> L("Même édition, une seule fiche.")
        OwnedCopyFate.SecondCopy -> null
    }

/** Where the reader stands with what they keep, in one line. */
object HeldLine {
    /**
     * "Lu en mars 2026", "En cours · 46%", "À lire · Depuis le 12 novembre", the recording named
     * first: it is not the book in hand.
     */
    fun copy(copy: Book, today: LocalDate = LocalDate.now()): String {
        val standing = when (copy.status) {
            ReadingStatus.READ -> copy.finishedAt?.let { L("Lu en %@", DateText.monthLongYear(DateText.local(it))) } ?: copy.status.label
            ReadingStatus.READING -> joined(copy.status.label, copy.progressUnderWayLabel)
            ReadingStatus.TO_READ -> joined(copy.status.label, copy.addedAt?.let { since(it, today) })
            ReadingStatus.DROPPED -> copy.status.label
        }
        return if (copy.format == BookFormat.AUDIOBOOK) joined(copy.format.label, standing) else standing
    }

    /** "Livre audio · Depuis le 12 novembre". */
    fun wanted(entry: WishlistEntry, today: LocalDate = LocalDate.now()): String =
        joined(entry.cover.format.label, entry.addedAt?.let { since(it, today) })

    /** The year said only when it is not this one. */
    private fun since(instant: Instant, today: LocalDate): String {
        val day = DateText.local(instant)
        if (day == today) return L("Depuis aujourd'hui")
        return L("Depuis le %@", if (day.year == today.year) DateText.dayMonthLong(day) else DateText.dayMonthLongYear(day))
    }

    private fun joined(first: String, second: String?): String = listOfNotNull(first, second).joinToString(" · ")
}

@Preview(showBackground = true)
@Composable
private fun HeldCardPreview() = PreviewSurface {
    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        HeldCard(Held.Wanted(WishlistEntry.OfWish(WishlistFixtures.wishes[0]))) {}
        HeldCard(Held.Wanted(WishlistEntry.OfEdition(WishlistFixtures.wishlist.awaited[0]))) {}
        HeldCard(Held.Copy(BookFixtures.preview, OwnedCopyFate.SecondCopy)) {}
        HeldCard(Held.Copy(BookFixtures.previewFromShelf, OwnedCopyFate.Joins(listOf(BookMedium.PRINT)))) {}
        HeldCard(Held.Copy(BookFixtures.previewFromShelf, OwnedCopyFate.SameEdition)) {}
    }
}

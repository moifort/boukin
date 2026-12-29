package com.polyforms.shiori.features.scan

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookMedium

/**
 * What the reader keeps already of a book a scan proposes: their copy, their wish for it, the
 * editions of it they await. The review draws a card for each, which opens its page.
 */
data class DraftHoldings(val ownedCopy: Book? = null, val wanted: List<WishlistEntry> = emptyList())

/** What saving a book the reader already keeps does with their copy. */
sealed interface OwnedCopyFate {
    /** It joins the copy, which gains these media: paper or screen, one book. */
    data class Joins(val media: List<BookMedium>) : OwnedCopyFate

    /** The very edition scanned again, the same ISBN: it joins the copy and adds nothing. */
    data object SameEdition : OwnedCopyFate

    /** It lands beside the copy, a second edition kept on purpose. */
    data object SecondCopy : OwnedCopyFate

    /** Whether adding the book gives the reader something: a medium their copy lacks. "Ajouter" then keeps the lead. */
    val bringsAMedium: Boolean get() = this is Joins
}

/**
 * As the server decides it: read rather than heard, in the same language and volume wherever both
 * say, the book joins the copy when it brings a medium the copy lacks, or when it is the very
 * edition, the same ISBN on both. Otherwise saving shelves a second copy.
 */
fun ownedCopyFate(draft: BookDraft, copy: Book): OwnedCopyFate {
    if (draft.format == BookFormat.AUDIOBOOK || copy.format == BookFormat.AUDIOBOOK) return OwnedCopyFate.SecondCopy
    val language = draft.language
    val heldLanguage = copy.language
    if (language != null && heldLanguage != null && language != heldLanguage) return OwnedCopyFate.SecondCopy
    val volume = draft.series?.volume
    val heldVolume = copy.series?.volume
    if (volume != null && heldVolume != null && volume != heldVolume) return OwnedCopyFate.SecondCopy
    val media = draft.media.filter { it !in copy.media }
    if (media.isNotEmpty()) return OwnedCopyFate.Joins(media)
    if (draft.isbn13 != null && draft.isbn13 == copy.isbn13) return OwnedCopyFate.SameEdition
    return OwnedCopyFate.SecondCopy
}

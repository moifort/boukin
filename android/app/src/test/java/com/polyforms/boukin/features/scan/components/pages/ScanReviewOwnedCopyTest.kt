package com.polyforms.boukin.features.scan.components.pages

import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
import com.polyforms.boukin.features.scan.ownedCopyFate
import com.polyforms.boukin.features.scan.OwnedCopyFate
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookMedium
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.VolumeKind
import org.junit.Assert.assertEquals
import org.junit.Test

/** What saving does with the copy the reader keeps, told apart as the server does. */
class ScanReviewOwnedCopyTest {
    private val isbn = "9782266320481"

    private fun draft(isbn13: String? = isbn, media: List<BookMedium> = listOf(BookMedium.PRINT), volume: Int? = null) = BookDraft(
        title = "Dune",
        authors = listOf("Frank Herbert"),
        media = media,
        isbn13 = isbn13,
        language = BookLanguage.FR,
        series = volume?.let { SeriesMembership("dune~fr", "Dune", it, VolumeKind.MAIN) },
    )

    private fun copy(isbn13: String? = isbn, media: List<BookMedium> = listOf(BookMedium.PRINT), volume: Int? = null) = Book(
        id = "dune",
        title = "Dune",
        authors = listOf("Frank Herbert"),
        media = media,
        isbn13 = isbn13,
        language = BookLanguage.FR,
        series = volume?.let { SeriesMembership("dune~fr", "Dune", it, VolumeKind.MAIN) },
        status = ReadingStatus.READ,
    )

    @Test
    fun `the very edition scanned again joins the copy`() {
        assertEquals(OwnedCopyFate.SameEdition, ownedCopyFate(draft(), copy()))
    }

    @Test
    fun `a new medium joins the copy, whatever the ISBN`() {
        assertEquals(
            OwnedCopyFate.Joins(listOf(BookMedium.DIGITAL)),
            ownedCopyFate(draft(isbn13 = "9780441172719", media = listOf(BookMedium.DIGITAL)), copy()),
        )
    }

    @Test
    fun `another edition on the same medium is a second copy`() {
        assertEquals(OwnedCopyFate.SecondCopy, ownedCopyFate(draft(isbn13 = "9780441172719"), copy()))
    }

    @Test
    fun `only a medium the copy lacks keeps the lead for adding`() {
        assertTrue(ownedCopyFate(draft(media = listOf(BookMedium.DIGITAL)), copy()).bringsAMedium)
        assertFalse(ownedCopyFate(draft(), copy()).bringsAMedium)
        assertFalse(ownedCopyFate(draft(isbn13 = null), copy()).bringsAMedium)
    }

    @Test
    fun `another volume is a second copy, even with the same ISBN`() {
        assertEquals(OwnedCopyFate.SecondCopy, ownedCopyFate(draft(volume = 2), copy(volume = 1)))
    }
}

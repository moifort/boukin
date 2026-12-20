package com.polyforms.shiori.features.discover

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.components.organisms.carried
import com.polyforms.shiori.features.discover.components.pages.unownedAddSections
import com.polyforms.shiori.shared.BookFormat
import org.junit.Assert.*
import org.junit.Test

class CarriedDraftTest {
    @Test fun onlyMenuSectionsCanChangeTheDisplayedFormat() {
        val single = unownedAddSections(BookFormat.MANGA, true, true, emptyList(), false)
        assertEquals(BookFormat.MANGA, single.single().taken)
        val both = unownedAddSections(BookFormat.MANGA, true, true, ReleaseFormat.entries, true)
        assertEquals(listOf(BookFormat.MANGA, BookFormat.AUDIOBOOK), both.map { it.taken })
        assertTrue(both.first().wishes)
        assertFalse(both.last().wishes)
        assertTrue(both.last().awaits)
        assertTrue(unownedAddSections(BookFormat.BOOK, false, false, emptyList(), true).isEmpty())
    }

    @Test fun changingMediumDropsOnlyEditionFacts() {
        val manga = BookDraft("Title", format = BookFormat.MANGA, isbn13 = "9781234567890", pageCount = 42, publisher = "Press")
        assertSame(manga, manga.carried(BookFormat.BOOK))
        val audio = manga.carried(BookFormat.AUDIOBOOK)
        assertTrue(audio.media.isEmpty())
        assertNull(audio.isbn13)
        assertNull(audio.publisher)
        assertNull(audio.pageCount)
        assertTrue(audio.carried(BookFormat.BOOK).media.isNotEmpty())
    }
}

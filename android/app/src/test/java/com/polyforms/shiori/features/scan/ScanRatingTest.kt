package com.polyforms.shiori.features.scan

import org.junit.Assert.*
import org.junit.Test
import com.polyforms.shiori.features.scan.components.pages.matchesScan

class ScanRatingTest {
    @Test fun correctionsInvalidateTheOriginalRating() {
        val draft = com.polyforms.shiori.features.book.BookDraft("Book", listOf("Author"))
        assertTrue(draft.matchesScan(draft))
        assertFalse(draft.copy(title = "Other").matchesScan(draft))
        assertFalse(draft.copy(authors = emptyList()).matchesScan(draft))
    }
}

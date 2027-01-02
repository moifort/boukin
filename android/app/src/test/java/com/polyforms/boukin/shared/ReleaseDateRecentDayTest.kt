package com.polyforms.boukin.shared

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** The day a book came out is said for a year, then no longer tells a reader anything. */
class ReleaseDateRecentDayTest {
    private fun isRecent(date: String) = ReleaseDateText.isRecentDay(date, LocalDate.of(2026, 12, 11))

    @Test
    fun `a day within the year is recent`() {
        assertTrue(isRecent("2026-12-11"))
        assertTrue(isRecent("2025-12-12"))
    }

    @Test
    fun `a day to come, a year old or without its day is not`() {
        assertFalse(isRecent("2026-12-12"))
        assertFalse(isRecent("2025-12-11"))
        assertFalse(isRecent("2026-12"))
    }
}

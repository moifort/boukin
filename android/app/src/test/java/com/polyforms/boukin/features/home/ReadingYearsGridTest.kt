package com.polyforms.boukin.features.home

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import com.polyforms.boukin.features.home.components.organisms.ReadingYearsLayout
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Test

/** The years the statistics show before « Voir plus »: whole years, while the covers before them stay under eighty. */
class ReadingYearsGridTest {
    private fun years(vararg counts: Int): List<ReadingYear> = counts.mapIndexed { index, count ->
        val year = 2026 - index
        ReadingYear(year, count, (0 until count).map { Book(id = "$year-$it", title = "Livre", authors = emptyList(), status = ReadingStatus.READ) })
    }

    @Test
    fun `a year starting under eighty is shown whole`() {
        assertEquals(2, ReadingYearsLayout.shownCount(years(79, 20, 5), 1))
        assertEquals(3, ReadingYearsLayout.shownCount(years(40, 20, 25, 3), 1))
        assertEquals(6, ReadingYearsLayout.shownCount(years(15, 15, 15, 15, 15, 15), 1))
        assertEquals(3, ReadingYearsLayout.shownCount(years(56, 21, 4, 1, 1), 1))
    }

    @Test
    fun `a year past eighty fills the page alone`() {
        assertEquals(1, ReadingYearsLayout.shownCount(years(150, 20, 5), 1))
        assertEquals(3, ReadingYearsLayout.shownCount(years(150, 20, 5), 2))
        assertEquals(2, ReadingYearsLayout.shownCount(years(63, 63, 10), 1))
        assertEquals(3, ReadingYearsLayout.shownCount(years(63, 63, 10), 2))
    }

    @Test
    fun `voir plus adds the next page`() {
        assertEquals(5, ReadingYearsLayout.shownCount(years(56, 21, 4, 1, 1), 2))
        assertEquals(4, ReadingYearsLayout.shownCount(years(50, 50, 50, 50, 50), 2))
        assertEquals(0, ReadingYearsLayout.shownCount(emptyList(), 1))
    }

    @Test
    fun `a friend shows four years regardless of cover count then all remaining years`() {
        val history = years(60, 60, 60, 60, 60, 60, 60)
        assertEquals(4, ReadingYearsLayout.shownCount(history, 1, 4))
        assertEquals(7, ReadingYearsLayout.shownCount(history, 2, 4))
        assertEquals(2, ReadingYearsLayout.shownCount(years(1, 1), 1, 4))
        assertEquals(0, ReadingYearsLayout.shownCount(emptyList(), 1, 4))
    }

    @Test
    fun `the page follows a year only when what is above it folds or its header is off the screen`() {
        assertFalse(ReadingYearsLayout.needsReveal(2025, enlarged = null, headerOnScreen = true))
        assertFalse(ReadingYearsLayout.needsReveal(2025, enlarged = 2025, headerOnScreen = true))
        assertFalse(ReadingYearsLayout.needsReveal(2026, enlarged = 2025, headerOnScreen = true))
        assertTrue(ReadingYearsLayout.needsReveal(2025, enlarged = 2026, headerOnScreen = true))
        assertTrue(ReadingYearsLayout.needsReveal(2026, enlarged = 2026, headerOnScreen = false))
    }

    @Test
    fun `the second tap of a double tap is not one`() {
        assertFalse(ReadingYearsLayout.isTap(now = 1_200, lastChange = 1_000))
        assertFalse(ReadingYearsLayout.isTap(now = 1_350, lastChange = 1_000))
        assertTrue(ReadingYearsLayout.isTap(now = 1_351, lastChange = 1_000))
    }

    @Test
    fun `a year draws the covers the page came near, whole rows`() {
        // Rows of 60 and a gap of 6: the third one starts at 132.
        assertEquals(27, ReadingYearsLayout.coversReached(133f, 9, 40f, 6f))
        assertEquals(18, ReadingYearsLayout.coversReached(132f, 9, 40f, 6f))
        assertEquals(0, ReadingYearsLayout.coversReached(-20f, 9, 40f, 6f))
        assertEquals(0, ReadingYearsLayout.coversReached(800f, 9, 0f, 6f))
    }

    @Test
    fun `a year is as tall as its rows and the gaps between them`() {
        assertEquals(0f, ReadingYearsLayout.gridHeight(0, 5, 40f, 6f), 0f)
        assertEquals(60f, ReadingYearsLayout.gridHeight(5, 5, 40f, 6f), 0f)
        assertEquals(126f, ReadingYearsLayout.gridHeight(6, 5, 40f, 6f), 0f)
    }
}

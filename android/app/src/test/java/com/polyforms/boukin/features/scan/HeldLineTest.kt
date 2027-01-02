package com.polyforms.boukin.features.scan

import com.polyforms.boukin.features.scan.components.organisms.HeldLine
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId

class HeldLineTest {
    private val today = LocalDate.of(2026, 12, 28)
    private fun copy(status: ReadingStatus) = Book(id = "copy", title = "Dune", authors = emptyList(), status = status)
    private fun daysAgo(days: Long) = today.minusDays(days).atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant()

    @Test
    fun `the year is said only when it is not this one`() {
        assertFalse(HeldLine.copy(copy(ReadingStatus.TO_READ).copy(addedAt = daysAgo(30)), today).contains("2026"))
        assertTrue(HeldLine.copy(copy(ReadingStatus.TO_READ).copy(addedAt = daysAgo(500)), today).contains("2025"))
    }

    @Test
    fun `a copy with no date says its status alone`() {
        assertEquals(ReadingStatus.READ.label, HeldLine.copy(copy(ReadingStatus.READ), today))
    }
}

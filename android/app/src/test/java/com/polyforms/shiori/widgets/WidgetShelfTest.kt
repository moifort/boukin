package com.polyforms.shiori.widgets

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneOffset

class WidgetShelfTest {
    private val now = Instant.parse("2026-12-31T23:30:00Z")
    private val a = WidgetBook("a", "A", date = "2026-12-31")
    private val b = WidgetBook("b", "B", date = "2027-01-01")

    @Test fun localNewYearClearsStatsButDiscoveriesFollowUtc() {
        val shelf = WidgetShelf(
            year = 2026, read = 1, pages = 300, hours = 2, months = listOf(1), finished = listOf(a),
            releases = listOf(a, b), discoveries = listOf(a), discoveryMonth = "2026-12",
        )
        val current = shelf.current(now, 0, ZoneOffset.ofHours(1))
        assertEquals(2027, current.year)
        assertEquals(0, current.read + current.pages + current.hours)
        assertTrue(current.months.isEmpty() && current.finished.isEmpty())
        assertEquals(listOf(b), current.releases)
        assertEquals(listOf(a), current.discoveries)
        assertTrue(shelf.current(now.plusSeconds(3600), 0).discoveries.isEmpty())
    }

    @Test fun pileCanShrinkBetweenShuffles() {
        val shelf = WidgetShelf(pile = listOf(a, b))
        assertEquals(listOf(b, a), shelf.current(now, 5).pile)
        assertEquals(listOf(a, b), shelf.pile)
        assertTrue(WidgetShelf().current(now, 5).pile.isEmpty())
    }

    @Test fun pageOverridesEstimateAndStaysWithinBounds() {
        val book = a.copy(percentage = 18)
        assertEquals(18, book.percent)
        assertEquals(62, book.copy(page = 412, pages = 664).percent)
        assertEquals(100, book.copy(page = 700, pages = 664).percent)
        assertEquals(0, book.copy(page = -1, pages = 664).percent)
    }

    @Test fun snapshotRoundTrips() {
        val shelf = WidgetShelf(reading = listOf(a), pile = listOf(b), audio = WidgetAudio(a, elapsed = 12.5))
        assertEquals(shelf, Json.decodeFromString<WidgetShelf>(Json.encodeToString(shelf)))
    }
}

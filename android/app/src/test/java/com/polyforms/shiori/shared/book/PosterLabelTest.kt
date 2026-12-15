package com.polyforms.shiori.shared.book

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Duration
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale

/** A book being read says since when it was started, not since its last page. */
class PosterLabelTest {
    private val now = Instant.parse("2026-12-14T12:00:00Z")

    private fun daysAgo(n: Long) = now.minus(Duration.ofDays(n))

    private fun reading(shelved: Long, started: Long? = null) = Book(
        id = "b",
        title = "Dune",
        authors = listOf("Frank Herbert"),
        status = ReadingStatus.READING,
        shelvedAt = daysAgo(shelved),
        startedAt = started?.let(::daysAgo),
    )

    @Test
    fun aBookBeingReadCountsFromTheDayItWasStartedNotItsLastPage() {
        val label = PosterLabel.of(reading(shelved = 0, started = 10), PosterLabel.Context.RECENT, now)
        assertEquals(PosterLabel.open(daysAgo(10), now), label.caption)
        assertTrue(label.marksReading)
    }

    @Test
    fun aBookStartedTodaySaysStartedWhateverItsShelfDay() {
        val label = PosterLabel.of(reading(shelved = 5, started = 0), PosterLabel.Context.RECENT, now)
        assertEquals(PosterLabel.open(now, now), label.caption)
    }

    @Test
    fun aBookBeingReadWithoutAStartFallsBackToItsShelfDay() {
        val label = PosterLabel.of(reading(shelved = 3), PosterLabel.Context.RECENT, now)
        assertEquals(PosterLabel.open(daysAgo(3), now), label.caption)
    }

    @Test
    fun aFavouriteOnTheEntryScreenSaysTheMonthItWasRead() {
        val previous = Locale.getDefault()
        Locale.setDefault(Locale.FRANCE)
        try {
            val loved = Book(
                id = "loved",
                title = "loved",
                authors = listOf("Auteur"),
                status = ReadingStatus.READ,
                shelvedAt = LocalDateTime.of(2025, 1, 14, 12, 0).atZone(ZoneId.systemDefault()).toInstant(),
            )
            assertEquals("Janv. 2025", PosterLabel.of(loved, PosterLabel.Context.LOVED_BY_YEAR, now).caption)
        } finally {
            Locale.setDefault(previous)
        }
    }
}

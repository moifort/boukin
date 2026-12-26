package com.polyforms.shiori.shared.book

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
    fun aFriendsReadingSaysHowLongInTheLargestUnit() {
        fun since(date: Instant) = PosterLabel.readingFor(date, now, ZoneId.of("UTC"))
        assertEquals(L("Depuis %lld min", 1), since(now))
        // A phone whose clock lags the server's.
        assertEquals(L("Depuis %lld min", 1), since(now.plusSeconds(90)))
        assertEquals(L("Depuis %lld min", 10), since(now.minus(Duration.ofMinutes(10))))
        assertEquals(L("Depuis %lld h", 3), since(now.minus(Duration.ofHours(3))))
        assertEquals(L("Depuis hier"), since(now.minus(Duration.ofHours(13))))
        assertEquals(L("Depuis hier"), since(daysAgo(1)))
        assertEquals(L("Depuis %lld jours", 5), since(daysAgo(5)))
        assertEquals(L("Depuis 1 semaine"), since(daysAgo(7)))
        assertEquals(L("Depuis %lld semaines", 3), since(daysAgo(21)))
        assertEquals(L("Depuis %lld mois", 5), since(daysAgo(175)))
        assertEquals(L("Depuis 1 an"), since(daysAgo(400)))
        assertEquals(L("Depuis %lld ans", 2), since(daysAgo(800)))
    }

    private fun read(rating: Double?, favorite: Boolean) =
        reading(shelved = 3).copy(status = ReadingStatus.READ, rating = rating, favorite = favorite)

    @Test
    fun aFavouriteWearsAHeartWhateverItsStars() {
        for (rating in listOf(null, 3.0, 5.0)) {
            val label = PosterLabel.of(read(rating, favorite = true), PosterLabel.Context.READ, now)
            assertTrue(label.isFavorite)
            assertEquals(L("Coup de cœur"), label.caption)
        }
    }

    @Test
    fun fiveStarsWithoutAHeartStayFiveStars() {
        val label = PosterLabel.of(read(5.0, favorite = false), PosterLabel.Context.READ, now)
        assertFalse(label.isFavorite)
        assertEquals(5.0, label.rating!!, 0.0)
        assertEquals("★★★★★", label.caption)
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

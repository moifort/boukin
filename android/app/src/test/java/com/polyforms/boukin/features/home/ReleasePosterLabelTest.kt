package com.polyforms.boukin.features.home

import com.polyforms.boukin.features.authors.components.organisms.shelfLabel
import com.polyforms.boukin.features.news.ReleaseSource
import com.polyforms.boukin.features.news.UpcomingRelease
import com.polyforms.boukin.shared.BookFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

/** A cover of "Prochaines sorties": the day in the calendar leaf, and in the foot what the leaf does not say. */
class ReleasePosterLabelTest {
    private fun release(date: String?, announcer: String? = "Pika") = UpcomingRelease(
        id = "author~blue-lock", source = ReleaseSource.AUTHOR, format = BookFormat.AUDIOBOOK, title = "Blue Lock",
        authors = listOf("Muneyuki Kaneshiro"), date = date, coverURL = null, seriesName = null, volume = null,
        author = null, sagaRating = null, sagaFavorite = false, announcer = announcer,
    )

    private fun day(offset: Long) = LocalDate.now().plusDays(offset).toString()

    @Test
    fun aReleaseToComeNamesWhoAnnouncesIt() {
        val label = HomeRelease.Announced(release(day(10))).posterLabel
        assertEquals(day(10), label.releaseDate)
        assertEquals("Pika", label.caption)
        assertEquals("", HomeRelease.Announced(release(day(10), announcer = null)).posterLabel.caption)
    }

    @Test
    fun aReleaseOutKeepsItsDayAndIsAvailable() {
        val label = HomeRelease.Announced(release(day(-3))).posterLabel
        assertEquals(day(-3), label.releaseDate)
        assertEquals("Disponible", label.caption)
    }

    @Test
    fun anUndatedReleaseIsAnnouncedInTheFootWithNoLeaf() {
        val home = HomeRelease.Announced(release(null)).posterLabel
        assertNull(home.releaseDate)
        assertEquals("Annoncé", home.caption)
        assertEquals(home, shelfLabel(release(null)))
    }

    @Test
    fun aDatedReleaseOfTheAuthorsShelfNamesItsAuthor() {
        val label = shelfLabel(release("2027-03"))
        assertEquals("2027-03", label.releaseDate)
        assertEquals("M. Kaneshiro", label.caption)
    }
}

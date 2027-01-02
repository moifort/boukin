package com.polyforms.boukin.features.home

import com.polyforms.boukin.features.discover.MonthlyDiscoveries
import com.polyforms.boukin.features.home.components.organisms.HomeHeroItem
import com.polyforms.boukin.features.news.ReleaseSource
import com.polyforms.boukin.features.news.UpcomingRelease
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.L
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class HomeHeroItemTest {
    private val today = LocalDate.of(2026, 10, 14)

    @Test
    fun `closes on the call to rate when nothing is rated`() {
        val unrated = MonthlyDiscoveries("2026-10", MonthlyDiscoveries.Status.NONE, emptyList(), needsRatings = true)
        val items = HomeHeroItem.items(emptyList(), emptyList(), needsRatingsMonth = unrated.needsRatingsMonth, today = today)
        assertEquals(listOf("needs-ratings-2026-10"), items.map { it.id })
        val rated = MonthlyDiscoveries("2026-10", MonthlyDiscoveries.Status.READY, emptyList())
        assertNull(rated.needsRatingsMonth)
    }

    @Test
    fun `a month all answered has no hero page`() {
        val done = MonthlyDiscoveries("2026-10", MonthlyDiscoveries.Status.READY, emptyList())
        val items = HomeHeroItem.items(emptyList(), done.shownOnHome, needsRatingsMonth = done.needsRatingsMonth, today = today)
        assertTrue(items.isEmpty())
    }

    @Test
    fun `a prompt closes the line and stands alone when nothing else does`() {
        val unrated = MonthlyDiscoveries("2026-10", MonthlyDiscoveries.Status.NONE, emptyList(), needsRatings = true)
        val items = HomeHeroItem.items(emptyList(), emptyList(), needsRatingsMonth = unrated.needsRatingsMonth, prompt = HomePrompt.KINDLE, today = today)
        assertEquals("prompt-kindle", items.last().id)
        val alone = HomeHeroItem.items(emptyList(), emptyList(), prompt = HomePrompt.FRIENDS, today = today)
        assertEquals(listOf("prompt-friends"), alone.map { it.id })
    }

    @Test
    fun `a shelf just begun says how far the selection is`() {
        val begun = MonthlyDiscoveries("2026-10", MonthlyDiscoveries.Status.NONE, emptyList(), needsRatings = true, booksNeeded = 3, booksRequired = 5)
        assertEquals(SelectionGoal("2026-10", held = 2, required = 5), begun.selectionGoal)
        assertNull(begun.needsRatingsMonth)
        val items = HomeHeroItem.items(emptyList(), emptyList(), prompt = HomePrompt.KINDLE, today = today, selectionGoal = begun.selectionGoal)
        assertEquals(listOf("few-books-2026-10", "prompt-kindle"), items.map { it.id })
        // An empty shelf has its own page, and a month chosen shows its books.
        assertNull(begun.copy(booksNeeded = 5).selectionGoal)
        assertNull(begun.copy(status = MonthlyDiscoveries.Status.READY).selectionGoal)
    }

    @Test
    fun `asks the ratings of the page shown and its neighbours alone`() {
        fun asked(shown: Int) = (0 until 17).filter { HomeHeroItem.prefetchesRating(it, shown) }
        assertEquals(listOf(0, 1), asked(shown = 0))
        assertEquals(listOf(4, 5, 6), asked(shown = 5))
    }

    private fun work(id: String, date: String, title: String = id, format: BookFormat = BookFormat.BOOK): HomeRelease = HomeRelease.Announced(
        UpcomingRelease(
            id = id,
            source = ReleaseSource.AUTHOR,
            format = format,
            title = title,
            authors = listOf("Martha Wells"),
            date = date,
            coverURL = null,
            seriesName = null,
            volume = null,
            author = null,
            sagaRating = null,
            sagaFavorite = false,
            favoriteAuthor = true,
        ),
    )

    @Test
    fun `an author's work leads once out and stays off the hero before`() {
        val items = HomeHeroItem.items(listOf(work("coming", "2026-10-16"), work("out", "2026-10-14")), emptyList(), today = today)
        assertEquals(listOf("release-announced-out"), items.map { it.id })
        assertEquals("release-announced-out", HomeHeroItem.newestReleaseOut(items, today))
    }

    /** Kept in the line by its alert past the turn of the month. */
    @Test
    fun `the badge names the month once it is over`() {
        assertEquals(L("Sortie ce mois-ci"), HomeHeroItem.releaseBadge("2026-10-01", today))
        val september = today.minusMonths(1).month.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.getDefault())
        assertEquals(L("Sortie en %@", september), HomeHeroItem.releaseBadge("2026-09-30", today))
    }

    @Test
    fun `an alert turns to the release it names, however old, and to the recording when it told one`() {
        val early = LocalDate.of(2026, 11, 2)
        val releases = listOf(
            work("newest", "2026-11-02", "Autre"),
            work("book", "2026-10-20", "Fondation"),
            work("audio", "2026-10-20", "Fondation", BookFormat.AUDIOBOOK),
            work("old", "2026-10-20", "Ancien"),
        )
        fun page(alert: String?): String? {
            val focus = HeroFocus(alert)
            val items = HomeHeroItem.items(releases, emptyList(), today = early, told = focus)
            assertTrue(items.none { it.id == "release-announced-old" })
            return HomeHeroItem.page(focus, items, early)
        }
        assertEquals("release-announced-book", page("« Fondation » de Martha Wells est sorti."))
        assertEquals("release-announced-audio", page("« Fondation », lu par Frédéric Kneip, est sorti en livre audio."))
        assertEquals("release-announced-book", page("\"Fondation\" by Martha Wells is out."))
        assertEquals("release-announced-newest", page("« Inconnu » est sorti."))
        assertEquals("release-announced-newest", page(null))
    }
}

package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.BookFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpcomingReleaseDestinationTest {
    private fun release(source: ReleaseSource, title: String?) = UpcomingRelease(
        id = "author~martha-wells~book~$title",
        source = source,
        format = BookFormat.BOOK,
        title = title,
        authors = listOf("Martha Wells"),
        date = "2027-05-05",
        coverURL = "https://covers.test/decay.jpg",
        seriesName = null,
        volume = null,
        author = UpcomingRelease.AuthorRef("martha-wells", "Martha Wells", true, null),
        sagaRating = null,
        sagaFavorite = false,
    )

    private val author = AuthorDestination("martha-wells", "Martha Wells")

    @Test
    fun `an author's work opens on its own page`() {
        val opened = UpcomingReleaseDestination.immediate(release(ReleaseSource.AUTHOR, "Platform Decay"))
        assertTrue(opened is UpcomingReleaseDestination.Work)
        opened as UpcomingReleaseDestination.Work
        assertEquals(author, opened.author)
        assertEquals("Platform Decay", opened.work.title)
        assertEquals(2027, opened.work.publishedIn)
        assertNull(opened.work.format)
    }

    @Test
    fun `a recording keeps its day, and leaves its year to its page`() {
        val opened = UpcomingReleaseDestination.immediate(release(ReleaseSource.AUTHOR, "Platform Decay").copy(format = BookFormat.AUDIOBOOK))
        opened as UpcomingReleaseDestination.Work
        assertEquals(ReleaseFormat.AUDIOBOOK, opened.work.format)
        assertEquals("2027-05-05", opened.work.date)
        assertNull(opened.work.publishedIn)
    }

    @Test
    fun `a work with no title yet opens its author`() {
        assertEquals(UpcomingReleaseDestination.Author(author), UpcomingReleaseDestination.immediate(release(ReleaseSource.AUTHOR, null)))
    }

    @Test
    fun `a volume and an edition are looked up`() {
        assertNull(UpcomingReleaseDestination.immediate(release(ReleaseSource.SAGA, "Tome 2")))
        assertNull(UpcomingReleaseDestination.immediate(release(ReleaseSource.AWAITED, "Tome 2")))
    }
}

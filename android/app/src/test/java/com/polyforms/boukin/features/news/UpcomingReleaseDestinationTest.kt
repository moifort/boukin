package com.polyforms.boukin.features.news

import com.polyforms.boukin.features.authors.AuthorDestination
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.narrators.NarratorDestination
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.book.PersonDestination
import com.polyforms.boukin.shared.book.authorDestinations
import com.polyforms.boukin.shared.book.narratorDestinations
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

    private val recording = release(ReleaseSource.NARRATOR, "Fondation").copy(
        id = "narrator~kneip~fondation",
        format = BookFormat.AUDIOBOOK,
        authors = listOf("Isaac Asimov"),
        author = null,
        narrator = "Frédéric Kneip",
        authorKeys = listOf("isaac-asimov"),
    )

    @Test
    fun `a narrator's recording opens on its own page, and its pill on the narrator`() {
        val opened = UpcomingReleaseDestination.immediate(recording) as UpcomingReleaseDestination.Recording
        assertEquals("Fondation", opened.work.title)
        assertEquals(ReleaseFormat.AUDIOBOOK, opened.work.format)
        assertEquals("kneip", opened.narratorKey)
        assertEquals("Isaac Asimov", opened.author)
        assertEquals(NarratorDestination("kneip", "Frédéric Kneip"), UpcomingReleaseDestination.narrator(recording))
    }

    @Test
    fun `a recording announced without its title opens its narrator`() {
        assertEquals(
            UpcomingReleaseDestination.Narrator(NarratorDestination("kneip", "Frédéric Kneip")),
            UpcomingReleaseDestination.immediate(recording.copy(title = null)),
        )
    }

    /** The author's line of a recording opens whoever wrote it, held in the library or not. */
    @Test
    fun `a recording's page draws its people from the first frame`() {
        val opened = UpcomingReleaseDestination.immediate(recording) as UpcomingReleaseDestination.Recording
        for (book in listOf(recording.cover, opened.work.release(opened.author).book("opened"))) {
            assertEquals(listOf(PersonDestination("isaac-asimov", "Isaac Asimov")), book.authorDestinations)
            assertEquals(listOf(PersonDestination("kneip", "Frédéric Kneip")), book.narratorDestinations)
        }
    }

    @Test
    fun `an author's recording names everybody who reads it`() {
        val announced = release(ReleaseSource.AUTHOR, "Platform Decay").copy(
            format = BookFormat.AUDIOBOOK,
            narrators = listOf("Matthieu Dahan", "Kelly Marot"),
            narratorKeys = listOf("matthieu-dahan", "kelly-marot"),
        )
        val opened = UpcomingReleaseDestination.immediate(announced) as UpcomingReleaseDestination.Work
        for (book in listOf(announced.cover, opened.work.release(opened.author.name).book("opened"))) {
            assertEquals(listOf("martha-wells"), book.authorDestinations.map { it.key })
            assertEquals(listOf("matthieu-dahan", "kelly-marot"), book.narratorDestinations.map { it.key })
        }
    }

    @Test
    fun `a volume and an edition are looked up`() {
        assertNull(UpcomingReleaseDestination.immediate(release(ReleaseSource.SAGA, "Tome 2")))
        assertNull(UpcomingReleaseDestination.immediate(release(ReleaseSource.AWAITED, "Tome 2")))
    }
}

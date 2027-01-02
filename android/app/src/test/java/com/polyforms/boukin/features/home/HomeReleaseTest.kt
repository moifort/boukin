package com.polyforms.boukin.features.home

import com.polyforms.boukin.features.authors.FollowedAuthor
import com.polyforms.boukin.features.discover.AuthorDiscovery
import com.polyforms.boukin.features.discover.DiscoveredWork
import com.polyforms.boukin.features.news.NarratorNews
import com.polyforms.boukin.features.news.ReleaseSource
import com.polyforms.boukin.features.news.UpcomingRelease
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.book.PersonDestination
import com.polyforms.boukin.shared.book.authorDestinations
import com.polyforms.boukin.shared.book.narratorDestinations
import org.junit.Assert.assertEquals
import org.junit.Test

class HomeReleaseTest {
    private val today = "2026-12-11"
    private val since = "2026-11-11"

    private fun work(id: String, date: String?, favorite: Boolean = true) = UpcomingRelease(
        id = id,
        source = ReleaseSource.AUTHOR,
        format = BookFormat.BOOK,
        title = id,
        authors = listOf("Martha Wells"),
        date = date,
        coverURL = null,
        seriesName = null,
        volume = null,
        author = null,
        sagaRating = null,
        sagaFavorite = false,
        favoriteAuthor = favorite,
    )

    private fun recording(id: String, date: String, narrator: String = "kneip") = narratorsNews(
        NarratorNews(
            id = "$narrator~$id",
            narratorKey = narrator,
            narrator = narrator,
            title = id,
            authors = listOf("Isaac Asimov"),
            date = date,
            coverURL = null,
            format = BookFormat.AUDIOBOOK,
        ),
    )

    private fun lined(vararg news: UpcomingRelease, releases: List<HomeRelease> = emptyList()) =
        withFavouriteAuthorsNews(releases, news.toList(), today, since).map { it.id }

    @Test
    fun `a favourite author's news is lined out first, then to come, then undated`() {
        assertEquals(
            listOf("announced-out", "announced-soon", "announced-undated"),
            lined(work("undated", null), work("soon", "2099-01-01"), work("out", "2026-12-10"), work("gone", "2026-10-01")),
        )
    }

    @Test
    fun `an author the reader did not heart brings nothing`() {
        assertEquals(emptyList<String>(), lined(work("other", "2026-12-10", favorite = false)))
    }

    @Test
    fun `the releases read as one line of days, the ones out oldest first`() {
        assertEquals(
            listOf("announced-nov-20", "announced-dec-03", "announced-dec-10", "announced-jan-02", "announced-jan-07"),
            lined(
                work("dec-10", "2026-12-10"),
                work("nov-20", "2026-11-20"),
                work("jan-07", "2099-01-07"),
                work("dec-03", "2026-12-03"),
                work("jan-02", "2099-01-02"),
            ),
        )
    }

    /** The releases come in newest first, and are lined up by day even with no news to slot in. */
    @Test
    fun `the releases line up by day without any news`() {
        val releases = listOf(work("dec-10", "2026-12-10"), work("dec-03", "2026-12-03")).map { HomeRelease.Announced(it) }
        assertEquals(listOf("announced-dec-03", "announced-dec-10"), lined(releases = releases))
    }

    @Test
    fun `a hearted narrator's recording out lately joins the ones out, and one to come or long out stays away`() {
        assertEquals(
            listOf("announced-narrator~kneip~out", "announced-soon"),
            lined(work("soon", "2099-01-01"), recording("out", "2026-12-10"), recording("old", "2026-10-01"), recording("later", "2099-01-01")),
        )
    }

    @Test
    fun `a recording read by two hearted narrators is shown once`() {
        assertEquals(
            listOf("announced-narrator~kneip~duo"),
            lined(recording("duo", "2026-12-10"), recording("duo", "2026-12-10", narrator = "gallienne")),
        )
    }

    @Test
    fun `an author's work is told as the recording only when no book is found`() {
        val row = discovery("Platform Decay")
        assertEquals(listOf(BookFormat.AUDIOBOOK), favouriteAuthorsNews(emptyList(), listOf(row), emptyList()).map { it.format })
        assertEquals(listOf(BookFormat.BOOK), favouriteAuthorsNews(listOf(row), listOf(row), emptyList()).map { it.format })
    }

    /** The web spells a work its own way for the book and for the recording. */
    @Test
    fun `a work spelled two ways is listed once, as the book`() {
        val news = favouriteAuthorsNews(listOf(discovery("L'Éveil d'Endymion")), listOf(discovery("L’éveil d’Endymion")), emptyList())
        assertEquals(listOf(BookFormat.BOOK), news.map { it.format })
    }

    @Test
    fun `a recording told by its author and its narrator is shown once, the author's`() {
        val byAuthor = work("gwendy", "2026-12-10").copy(title = "La Dernière Mission de Gwendy", format = BookFormat.AUDIOBOOK)
        assertEquals(listOf("announced-gwendy"), lined(byAuthor, recording("La dernière Mission de Gwendy", "2026-12-10")))
    }

    /** The hero's lines, as on the page of a book held. */
    @Test
    fun `a narrator's recording names its author and its narrator on the hero`() {
        val tile = releaseTile(HomeRelease.Announced(recording("out", "2026-12-10").copy(authorKeys = listOf("isaac-asimov"))))
        assertEquals(listOf(PersonDestination("isaac-asimov", "Isaac Asimov")), tile.authorDestinations)
        assertEquals(listOf(PersonDestination("kneip", "kneip")), tile.narratorDestinations)
    }

    private fun discovery(title: String) = AuthorDiscovery(
            author = FollowedAuthor(
                key = "martha-wells",
                name = "Martha Wells",
                indexLetter = "W",
                bookCount = 1,
                seriesCount = 0,
                favoriteCount = 0,
                averageRating = null,
                shelvedAt = null,
                books = emptyList(),
                favorite = true,
            ),
            next = DiscoveredWork(title = title, date = "2099-05-05", isbn13 = null, coverURL = null, seriesName = null, volume = null),
            recent = emptyList(),
            awaited = emptyList(),
        )
}

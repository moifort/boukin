package com.polyforms.shiori.features.home

import com.polyforms.shiori.features.discover.AuthorDiscovery
import com.polyforms.shiori.features.discover.DiscoveredWork
import com.polyforms.shiori.features.discover.FollowedAuthor
import com.polyforms.shiori.features.news.NarratorNews
import com.polyforms.shiori.features.news.ReleaseSource
import com.polyforms.shiori.features.news.UpcomingRelease
import com.polyforms.shiori.shared.BookFormat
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
    fun `a hearted narrator's recording out lately leads, and one to come or long out stays away`() {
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
    fun `an author's work is the book, listed once, even found among the recordings`() {
        val row = AuthorDiscovery(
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
            next = DiscoveredWork(title = "Platform Decay", date = "2099-05-05", isbn13 = null, coverURL = null, seriesName = null, volume = null),
            recent = emptyList(),
            awaited = emptyList(),
        )
        assertEquals(listOf(BookFormat.BOOK), favouriteAuthorsNews(emptyList(), listOf(row), emptyList()).map { it.format })
        assertEquals(1, favouriteAuthorsNews(listOf(row), listOf(row), emptyList()).size)
    }
}

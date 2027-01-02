package com.polyforms.boukin.features.discover

import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.features.discover.components.pages.unownedAddSections
import com.polyforms.boukin.features.friends.AudioAvailability
import com.polyforms.boukin.features.friends.takenAs
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.FollowedSeries
import org.junit.Assert.assertEquals
import org.junit.Test

/** An album, a comic or a manga is next to never recorded: no menu offers its audio. */
class DrawnStoryTest {
    private fun saga(isAudio: Boolean = false, opened: BookFormat? = null) = FollowedSeries(
        seriesId = "frieren", name = "Frieren", isAudio = isAudio, author = "Kanehito Yamada", language = null,
        state = null, genre = null, ownedCount = 1, openedFormat = opened,
    )

    @Test
    fun `a drawn story is taken as what it is alone`() {
        assertEquals(listOf(BookFormat.MANGA), BookFormat.MANGA.takenAs)
        assertEquals(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), BookFormat.BOOK.takenAs)
        assertEquals(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), BookFormat.AUDIOBOOK.takenAs)
    }

    @Test
    fun `Audible has the last word on a friend's book`() {
        assertEquals(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), BookFormat.BOOK.takenAs(null))
        assertEquals(listOf(BookFormat.BOOK), BookFormat.BOOK.takenAs(AudioAvailability.UNAVAILABLE))
        assertEquals(listOf(BookFormat.COMIC), BookFormat.COMIC.takenAs(null))
        assertEquals(listOf(BookFormat.COMIC, BookFormat.AUDIOBOOK), BookFormat.COMIC.takenAs(AudioAvailability.AVAILABLE))
    }

    @Test
    fun `a drawn volume's menu holds one section`() {
        val sections = unownedAddSections(BookFormat.MANGA, canTake = true, wishes = true, awaitable = emptyList(), everyFormat = true)
        assertEquals(listOf(ReleaseFormat.BOOK), sections.map { it.format })
        assertEquals(BookFormat.MANGA, sections.single().taken)
    }

    @Test
    fun `a volume takes the drawn format of its saga`() {
        val volume = DiscoveredVolume(16, "Frieren 16", null, null, null)
        fun format(saga: FollowedSeries) = DiscoveryVolume(SagaDiscovery(saga, SagaReleases(true, volume)), volume).book.format
        assertEquals(BookFormat.MANGA, format(saga(opened = BookFormat.MANGA)))
        assertEquals(BookFormat.BOOK, format(saga()))
        assertEquals(BookFormat.AUDIOBOOK, format(saga(isAudio = true, opened = BookFormat.AUDIOBOOK)))
    }

    @Test
    fun `a drawn suggestion is taken as what it is`() {
        val suggestion = DebugFixtures.discoveries.suggestions[0]
        assertEquals(listOf(BookFormat.MANGA), suggestion.copy(drawnFormat = BookFormat.MANGA).takenFormats)
        assertEquals(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), suggestion.copy(drawnFormat = null).takenFormats)
    }
}

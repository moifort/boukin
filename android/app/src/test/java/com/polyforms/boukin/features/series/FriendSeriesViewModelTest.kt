package com.polyforms.boukin.features.series

import com.polyforms.boukin.features.book.BookAddition
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.friends.FriendSaga
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookSeries
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.Volume
import com.polyforms.boukin.shared.VolumeKind
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A saga opened from a friend's shelf: what the reader holds of it stands beside the friend's list, never in it. */
class FriendSeriesViewModelTest {
    private fun held(number: Int?, title: String = "T$number", kind: VolumeKind = VolumeKind.MAIN) = Book(
        id = "mine-${number ?: title}", title = title, authors = listOf("Patrick Rothfuss"),
        series = SeriesMembership("kkc", "Chronique du tueur de roi", number, kind), status = ReadingStatus.READ,
    )

    private fun lacking(number: Int) = DiscoveredVolume(number, "T$number", null, null, null)

    /** The saga on a friend's shelf, its catalogue recording no language. */
    private fun page(mine: List<Book>, added: Book = held(3)): SeriesViewModel {
        val client = object : SeriesClient by SeriesClient.live {
            override suspend fun friendScreen(friendId: String, seriesId: String): Triple<BookSeries?, FriendSaga?, List<Book>> =
                Triple(BookSeries(id = "kkc", language = null, name = "Chronique du tueur de roi", author = "Patrick Rothfuss", description = null), null, mine)

            override suspend fun addBook(draft: BookDraft, lookUp: BookAddition.LookUp?) = added
        }
        return SeriesViewModel("kkc", null, SeriesFriend("camille", "Camille"), client, CoroutineScope(Dispatchers.Unconfined), caching = false)
            .also { runBlocking { it.load() } }
    }

    @Test
    fun `a volume the friend lacks is the reader's copy when they hold it`() {
        val viewModel = page(listOf(held(2)))
        assertEquals("mine-2", viewModel.copyOf(lacking(2))?.id)
        assertNull(viewModel.copyOf(lacking(4)))
        assertTrue(viewModel.owned.isEmpty())
        assertEquals(1, viewModel.announcedSaga?.series?.ownedCount)
    }

    @Test
    fun `a volume added from a friend's shelf joins the reader's own`() = runBlocking {
        val viewModel = page(emptyList())
        assertNull(viewModel.add(Volume(3, "T3", null, VolumeKind.MAIN), "Patrick Rothfuss", BookFormat.BOOK))
        assertTrue(viewModel.owned.isEmpty())
        assertEquals("mine-3", viewModel.copyOf(lacking(3))?.id)
    }

    @Test
    fun `an annex filed under another kind is found by its title`() {
        val viewModel = page(listOf(held(null, "La Musique du silence", VolumeKind.SPIN_OFF)))
        val annex = Volume(null, "La musique du Silence", null, VolumeKind.entries.first { it != VolumeKind.MAIN && it != VolumeKind.SPIN_OFF })
        assertEquals("mine-La Musique du silence", viewModel.copyOf(annex)?.id)
    }
}

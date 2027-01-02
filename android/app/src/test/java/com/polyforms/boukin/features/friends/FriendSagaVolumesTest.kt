package com.polyforms.boukin.features.friends

import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.Volume
import com.polyforms.boukin.shared.VolumeKind
import com.polyforms.boukin.shared.copyOf
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A friend's book shows every volume of its saga, the friend's in place, heard or read as it is. */
class FriendSagaVolumesTest {
    private fun volume(id: String, format: BookFormat = BookFormat.BOOK) =
        Book(id = id, title = id, authors = listOf("Patrick Rothfuss"), format = format, status = ReadingStatus.READ)

    @Test
    fun theRowHoldsTheFriendsVolumesReadAsTheBookIs() {
        val book = volume("1")
        val volumes = listOf(book, volume("1-audio", BookFormat.AUDIOBOOK), volume("2"), volume("3"))
        assertEquals(listOf("1", "2", "3"), railVolumes(book, volumes).map { it.id })
    }

    @Test
    fun aHeardBookKeepsTheHeardVolumes() {
        val book = volume("a1", BookFormat.AUDIOBOOK)
        val volumes = listOf(volume("1"), book, volume("a2", BookFormat.AUDIOBOOK))
        assertEquals(listOf("a1", "a2"), railVolumes(book, volumes).map { it.id })
    }

    @Test
    fun aBookMissingFromTheVolumesStandsAlone() {
        assertEquals(emptyList<Book>(), railVolumes(volume("x"), listOf(volume("1"), volume("2"))))
    }

    private fun numbered(number: Int) =
        volume("kkc-$number").copy(series = SeriesMembership("kkc", "Chronique du tueur de roi", number, VolumeKind.MAIN))

    private val spine = (1..4).map { Volume(it, "Tome $it", 2007, VolumeKind.MAIN) }

    /** The page of the friend's first volume, once the book and its saga have answered. */
    private fun page(saga: suspend () -> FriendSagaShelf): FriendBookViewModel = runBlocking {
        val client = object : FriendsClient by FriendsFixtures.client {
            override suspend fun book(friendId: String, bookId: String) = FriendBook(numbered(1), inLibrary = false)
            override suspend fun sagaVolumes(friendId: String, seriesId: String) = saga()
        }
        FriendBookViewModel("camille", "kkc-1", client, this, caching = false).apply {
            load()
            loadSagaVolumes()
        }
    }

    @Test
    fun theRowListsEveryVolumeOfTheCatalogue() {
        val row = page { FriendSagaShelf((1..3).map(::numbered), spine) }.sagaVolumes
        assertEquals(listOf("kkc-1", "kkc-2", "kkc-3", "missing-main-4"), row.map { it.id })
        assertTrue(row.last() is SeriesStripItem.Missing)
    }

    @Test
    fun withoutACatalogueTheRowHoldsTheFriendsVolumes() {
        assertEquals(listOf("kkc-1", "kkc-2"), page { FriendSagaShelf((1..2).map(::numbered)) }.sagaVolumes.map { it.id })
    }

    @Test
    fun aFriendSharingNoOtherVolumeStillPlacesTheBookInTheCatalogue() {
        assertEquals(
            listOf("kkc-1", "missing-main-2", "missing-main-3", "missing-main-4"),
            page { FriendSagaShelf(spine = spine) }.sagaVolumes.map { it.id },
        )
    }

    @Test
    fun aVolumeOffTheSpineClosesTheRow() {
        val row = page { FriendSagaShelf(listOf(numbered(1), numbered(7)), spine) }.sagaVolumes
        assertEquals("kkc-7", row.last().id)
    }

    private fun lacking(number: Int, title: String = "T$number") = DiscoveredVolume(number, title, null, null, null)

    @Test
    fun aVolumeTheFriendLacksOpensItsOwnPage() {
        val opened = page { FriendSagaShelf((1..3).map(::numbered), spine) }.destinationOfLacking(lacking(4))
        val volume = (opened as FriendLackingVolume.Unowned).volume
        assertEquals(4, volume.volume.number)
        assertEquals("kkc", volume.saga.series.seriesId)
    }

    @Test
    fun aVolumeTheFriendLacksOpensTheReadersCopy() {
        val held = numbered(2).copy(id = "mine-2")
        val opened = page { FriendSagaShelf(spine = spine, mine = listOf(held)) }.destinationOfLacking(lacking(2))
        assertEquals(FriendLackingVolume.Mine(held), opened)
    }

    @Test
    fun aRecordingIsNotTheCopyOfAPrintedVolume() {
        val heard = numbered(2).copy(format = BookFormat.AUDIOBOOK)
        assertNull(listOf(heard).copyOf(lacking(2), heard = false))
        assertEquals(heard, listOf(heard).copyOf(lacking(2), heard = true))
    }

    @Test
    fun aSagaThatFailsLeavesTheRowToTheBook() {
        assertEquals(emptyList<SeriesStripItem>(), page { throw java.net.UnknownHostException() }.sagaVolumes)
    }
}

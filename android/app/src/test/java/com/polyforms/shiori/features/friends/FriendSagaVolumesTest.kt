package com.polyforms.shiori.features.friends

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Test

/** A friend's book shows every volume they share of its saga, heard or read as it is. */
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
}

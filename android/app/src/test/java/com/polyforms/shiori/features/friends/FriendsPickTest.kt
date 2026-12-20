package com.polyforms.shiori.features.friends

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FriendsPickTest {
    @Test fun noVisibleFriendClearsCachedBooks() {
        val book = com.polyforms.shiori.shared.Book("id", "Title", listOf("A"),
            status = com.polyforms.shiori.shared.ReadingStatus.READING)
        val entry = FriendsShelfEntry("lea", "Léa", FriendBook(book, false))
        val shelf = FriendsShelf(reading = listOf(entry, entry.copy(friendId = "other")))
        assertEquals(FriendsShelf(), shelf.visibleTo(emptyList()))
        assertEquals(listOf(entry), shelf.visibleTo(listOf("lea")).reading)
    }

    @Test
    fun `an only friend stands picked, chosen or not`() {
        assertEquals("lea", FriendsPick.shown(listOf("lea"), null))
        assertEquals("lea", FriendsPick.shown(listOf("lea"), "lea"))
    }

    @Test
    fun `several friends show the one picked, nobody picked meaning everyone`() {
        assertNull(FriendsPick.shown(listOf("lea", "marc"), null))
        assertEquals("marc", FriendsPick.shown(listOf("lea", "marc"), "marc"))
    }

    @Test
    fun `no friend shows nobody, for the invitation`() {
        assertNull(FriendsPick.shown(emptyList(), null))
    }

    @Test
    fun `a friend still there stays picked`() {
        assertEquals("marc", FriendsPick.kept(listOf("lea", "marc", "sophie"), "marc"))
    }

    @Test
    fun `a friend gone lets the pick go, back to everyone`() {
        assertNull(FriendsPick.kept(listOf("lea", "marc", "sophie"), "hugo"))
    }

    @Test
    fun `down to one friend or none, the pick is let go so a second friend finds everyone`() {
        assertNull(FriendsPick.kept(listOf("lea"), "lea"))
        assertNull(FriendsPick.kept(emptyList(), "lea"))
    }
}

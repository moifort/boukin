package com.polyforms.shiori.features.friends

import com.polyforms.shiori.features.library.components.pages.BookVerdict
import com.polyforms.shiori.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FriendShelfMenuTest {
    @Test
    fun onlyTheLikedAndTheLovedHideTheMenu() {
        assertFalse(FriendShelfFilter.Loved.showsStatusMenu)
        assertFalse(FriendShelfFilter.Liked.showsStatusMenu)
        assertTrue(FriendShelfFilter.All.showsStatusMenu)
        assertTrue(FriendShelfFilter.Status(ReadingStatus.READ).showsStatusMenu)
    }

    @Test
    fun aFilterIsAStatusOrAVerdict() {
        assertEquals(BookVerdict.LIKED, FriendShelfFilter.Liked.verdict)
        assertEquals(BookVerdict.LOVED, FriendShelfFilter.Loved.verdict)
        assertNull(FriendShelfFilter.Status(ReadingStatus.READ).verdict)
        assertEquals(ReadingStatus.READ, FriendShelfFilter.keeping(ReadingStatus.READ).onlyStatus)
        assertEquals(FriendShelfFilter.All, FriendShelfFilter.keeping(null))
    }

    @Test
    fun theLikedBooksFollowTheFriendsPicked() {
        val shelf = FriendsShelf(liked = FriendsFixtures.shelf.liked)
        val friend = shelf.liked.first().friendId
        assertFalse(shelf.isEmpty)
        assertEquals(listOf(friend), shelf.narrowed(listOf(friend)).liked.map { it.friendId }.distinct())
        assertTrue(shelf.narrowed(listOf("nobody")).isEmpty)
    }
}

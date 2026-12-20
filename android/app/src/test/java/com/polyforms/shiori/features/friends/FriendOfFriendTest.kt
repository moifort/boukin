package com.polyforms.shiori.features.friends

import org.junit.Assert.*
import org.junit.Test

class FriendOfFriendTest {
    @Test fun onlyKnownUninvitedStrangersCanBeInvited() {
        val person = FriendOfFriend("one", "one", mutual = false)
        assertTrue(person.canInvite)
        assertFalse(person.copy(userId = null).canInvite)
        assertFalse(person.copy(mutual = true).canInvite)
        assertFalse(person.copy(invited = true).canInvite)
        assertFalse(person.copy(sending = true).canInvite)
    }
}

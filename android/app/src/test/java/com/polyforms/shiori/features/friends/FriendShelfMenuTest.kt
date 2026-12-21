package com.polyforms.shiori.features.friends

import org.junit.Assert.*
import org.junit.Test

class FriendShelfMenuTest {
    @Test fun onlyFavouritesHideTheMenu() {
        assertFalse(FriendShelfFilter.Loved.showsStatusMenu)
        assertTrue(FriendShelfFilter.All.showsStatusMenu)
        assertTrue(FriendShelfFilter.Status(com.polyforms.shiori.shared.ReadingStatus.READ).showsStatusMenu)
    }
}

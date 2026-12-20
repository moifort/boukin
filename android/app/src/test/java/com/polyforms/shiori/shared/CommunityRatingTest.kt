package com.polyforms.shiori.shared

import org.junit.Assert.assertEquals
import org.junit.Test

class CommunityRatingTest {
    @Test fun compactCounts() {
        assertEquals("999", CommunityRating(4.0, 999).countLabel)
        assertEquals("1k", CommunityRating(4.0, 1999).countLabel)
        assertEquals("1M", CommunityRating(4.0, 1000000).countLabel)
    }
}

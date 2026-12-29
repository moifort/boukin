package com.polyforms.shiori.shared

import com.polyforms.shiori.graphql.type.RatingSource
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CommunityRatingTest {
    @Test fun compactCounts() {
        assertEquals("999", CommunityRating(4.0, 999).countLabel)
        assertEquals("1k", CommunityRating(4.0, 1999).countLabel)
        assertEquals("1M", CommunityRating(4.0, 1000000).countLabel)
    }

    @Test fun anUnknownSourceIsDrawnWithoutALogo() {
        assertEquals(CommunityRating.Source.AUDIBLE, RatingSource.AUDIBLE.asDomain)
        assertNull(RatingSource.UNKNOWN__.asDomain)
    }

    @Test fun aRatingKeptBeforeItsSourceIsStillRead() {
        assertEquals(CommunityRating(4.5, 12), Json.decodeFromString(CommunityRating.serializer(), """{"stars":4.5,"count":12}"""))
    }
}

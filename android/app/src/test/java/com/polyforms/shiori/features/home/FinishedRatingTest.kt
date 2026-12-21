package com.polyforms.shiori.features.home

import org.junit.Assert.*
import org.junit.Test

class FinishedRatingTest {
    @Test fun clearedStarsSubmitNoRating() {
        assertNull(com.polyforms.shiori.features.home.components.organisms.finishedRating(0.0))
        assertEquals(4.5, com.polyforms.shiori.features.home.components.organisms.finishedRating(4.5))
    }
}

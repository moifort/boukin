package com.polyforms.shiori.shared.components.atoms

import org.junit.Assert.assertEquals
import org.junit.Test

class InteractiveStarRatingTest {
    private fun stars(x: Float, slide: Boolean = false, clear: Boolean = true) =
        ratingAt(x, 100f, 5, 3.5, slide, clear)

    @Test
    fun `a tap on the given half star clears it but a slide back to it keeps it`() {
        assertEquals(0.0, stars(65f), 0.0)
        assertEquals(3.5, stars(65f, slide = true), 0.0)
        assertEquals(3.5, stars(65f, clear = false), 0.0)
        assertEquals(4.0, stars(71f), 0.0)
    }

    @Test
    fun `only a clearable slide beyond the leading edge goes below one`() {
        assertEquals(1.0, stars(0f, slide = true), 0.0)
        assertEquals(0.0, stars(-1f, slide = true), 0.0)
        assertEquals(1.0, stars(-1f, slide = true, clear = false), 0.0)
        assertEquals(5.0, stars(140f, slide = true), 0.0)
    }
}

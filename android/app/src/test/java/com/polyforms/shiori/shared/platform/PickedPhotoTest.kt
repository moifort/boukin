package com.polyforms.shiori.shared.platform

import org.junit.Assert.assertEquals
import org.junit.Test

class PickedPhotoTest {
    @Test
    fun `a photo is brought to the size asked on its long side`() {
        assertEquals(1000 to 750, sizeWithin(1000, width = 4000, height = 3000))
        assertEquals(750 to 1000, sizeWithin(1000, width = 3000, height = 4000))
        assertEquals(2400 to 1800, sizeWithin(2400, width = 16320, height = 12240))
    }

    @Test
    fun `a photo already small enough keeps its size`() {
        assertEquals(1000 to 600, sizeWithin(1000, width = 1000, height = 600))
        assertEquals(320 to 480, sizeWithin(1000, width = 320, height = 480))
    }

    @Test
    fun `a very long strip keeps a side to draw`() {
        assertEquals(1000 to 1, sizeWithin(1000, width = 20000, height = 3))
    }
}

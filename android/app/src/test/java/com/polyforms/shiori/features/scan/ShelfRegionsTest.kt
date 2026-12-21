package com.polyforms.shiori.features.scan

import org.junit.Assert.*
import org.junit.Test

class ShelfRegionsTest {
    @Test fun smallPhotosStayWhole() {
        assertEquals(listOf(NormalizedBox(0.0, 0.0, 1.0, 1.0)), ScanApi.regions(1199, 800))
        assertEquals(1, ScanApi.regions(0, 0).size)
    }

    @Test fun tilesOverlapAndReachTheFarEdge() {
        val wide = ScanApi.regions(1200, 800)
        assertEquals(2, wide.size)
        assertTrue(wide.first().width > wide.last().x)
        assertEquals(1.0, wide.last().x + wide.last().width, 0.0001)
        val tall = ScanApi.regions(800, 2400)
        assertTrue(tall.first().height > tall.last().y)
        assertEquals(1.0, tall.last().height + tall.last().y, 0.0001)
    }
}

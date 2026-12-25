package com.polyforms.shiori.shared.components.molecules

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FigureWidthsTest {
    @Test
    fun `figures that fit share the width evenly`() {
        assertEquals(listOf(100f, 100f, 100f), figureWidths(listOf(40f, 90f, 20f), 300f))
    }

    @Test
    fun `a figure wider than its share keeps its own and the others share the rest`() {
        assertEquals(listOf(75f, 150f, 75f), figureWidths(listOf(40f, 150f, 20f), 300f))
    }

    @Test
    fun `figures the line cannot hold scroll`() {
        assertNull(figureWidths(listOf(200f, 150f), 300f))
    }
}

package com.polyforms.boukin.shared

import org.junit.Assert.assertEquals
import org.junit.Test

class HeldRowsTest {
    @Test
    fun `held rows go back where they stood, whatever the order they were acted on`() {
        val shown = listOf("a", "b", "c", "d")
        assertEquals(shown, listOf("b", "d").keeping(listOf("c", "a"), asIn = shown) { it })
    }

    @Test
    fun `a row the server still offers is not doubled, and nothing held changes nothing`() {
        val shown = listOf("a", "b")
        assertEquals(listOf("b", "a"), listOf("b", "a").keeping(listOf("a"), asIn = shown) { it })
        assertEquals(listOf("c"), listOf("c").keeping(emptyList(), asIn = shown) { it })
    }
}

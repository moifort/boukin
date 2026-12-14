package com.polyforms.shiori.shared.components

import com.polyforms.shiori.shared.components.atoms.WholeWords
import com.polyforms.shiori.shared.components.organisms.CoverPrint
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A coverless book's title is never cut inside a word. */
class CoverPrintTest {
    /** A font whose every letter is 0.6 of its size wide. */
    private fun widest(text: String): (Float) -> Float = { size -> (CoverPrint.units(text).maxOfOrNull { it.length } ?: 0) * size * 0.6f }

    @Test
    fun wordsBreakAfterAHyphenAndCjkBetweenCharacters() {
        assertEquals(listOf("Jean-", "Christophe", "Grangé"), CoverPrint.units("Jean-Christophe  Grangé"))
        assertEquals(listOf("風", "の", "歌"), CoverPrint.units("風の歌"))
    }

    @Test
    fun theWidestWordFitsTheLine() {
        val width = 102f
        val size = CoverPrint.titleSize("Communicate", width, widest("Communicate"))!!
        assertTrue(widest("Communicate")(size) <= CoverPrint.printWidth(width))
    }

    @Test
    fun aThumbnailCarriesTheInitial() {
        assertNull(CoverPrint.titleSize("Dune", 40f, widest("Dune")))
        assertEquals("E", CoverPrint.initial("« endymion »"))
    }

    @Test
    fun aTitleTooSmallToReadGivesWayToTheInitial() {
        assertNull(CoverPrint.titleSize("Anticonstitutionnellementissimement", 48f, widest("Anticonstitutionnellementissimement")))
    }

    @Test
    fun aRowTitleShrinksToKeepItsWordWholeDownToHalf() {
        assertEquals(1f, WholeWords.scale(200f) { it * 100f }, 0f)
        assertEquals(0.5f, WholeWords.scale(20f) { it * 100f }, 0f)
        assertTrue(WholeWords.scale(80f) { it * 100f } * 100f <= 80f * 0.98f)
    }
}

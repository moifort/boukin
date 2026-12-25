package com.polyforms.shiori.features.book

import com.polyforms.shiori.features.book.components.pages.PersonWords
import com.polyforms.shiori.features.book.components.pages.typedPersonWords
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PersonWordsTest {
    @Test
    fun `either half stands alone, trimmed`() {
        assertEquals(PersonWords("Léa", null), typedPersonWords(" Léa ", "  "))
        assertEquals(PersonWords(null, "Joyeux Noël"), typedPersonWords("", "Joyeux Noël\n"))
    }

    @Test
    fun `naming nobody and saying nothing takes the record back`() {
        assertNull(typedPersonWords(" ", "\n"))
    }
}

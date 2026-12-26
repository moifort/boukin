package com.polyforms.shiori.features.people

import com.polyforms.shiori.features.people.components.organisms.settledOrder
import org.junit.Assert.assertEquals
import org.junit.Test

class PersonNameRowTest {
    private val marc = KnownPerson("Marc")
    private val hugo = KnownPerson("Hugo")

    @Test
    fun `nobody placed moves when the server names more people`() {
        assertEquals(listOf("marc", "hugo"), settledOrder(listOf("marc"), listOf(hugo, marc), ""))
    }

    @Test
    fun `whoever the field names leads once they arrive`() {
        assertEquals(listOf("hugo", "marc"), settledOrder(listOf("marc"), listOf(marc, hugo), "Hugo"))
    }
}

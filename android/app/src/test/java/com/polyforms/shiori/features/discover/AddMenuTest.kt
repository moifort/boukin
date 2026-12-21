package com.polyforms.shiori.features.discover

import org.junit.Assert.*
import org.junit.Test
import com.polyforms.shiori.shared.components.molecules.addIconOnly

class AddMenuTest {
    @Test fun labelFollowsTheCurrentState() {
        assertTrue(addIconOnly(false, round = true, compact = false))
        assertFalse(addIconOnly(true, round = true, compact = false))
        assertTrue(addIconOnly(true, round = false, compact = true))
        assertFalse(addIconOnly(false, round = false, compact = true))
    }
}

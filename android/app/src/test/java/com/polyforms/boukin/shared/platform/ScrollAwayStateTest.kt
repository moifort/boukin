package com.polyforms.boukin.shared.platform

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** When a bar that scrolls away draws a ground under itself. */
class ScrollAwayStateTest {
    @Test
    fun `clear over the top of the page in both schemes`() {
        val bar = ScrollAwayState()
        assertFalse(bar.showsGround(isDark = true))
        assertFalse(bar.showsGround(isDark = false))
    }

    @Test
    fun `off the top, light always takes a ground and dark only under a called bar`() {
        val bar = ScrollAwayState()
        bar.leaveTop(true)
        bar.call(false)
        assertFalse(bar.showsGround(isDark = true))
        assertTrue(bar.showsGround(isDark = false))
        bar.call(true)
        assertTrue(bar.showsGround(isDark = true))
    }
}

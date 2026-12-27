package com.polyforms.shiori.shared

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.components.molecules.DiscoveryTipPlacement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** The first-time bubbles: what "Compris" settles, one on screen at a time, and where each stands. */
class DiscoveryTipsTest {
    private class Memory : DiscoveryTipsMemory {
        private var kept = emptySet<String>()
        override fun read() = kept
        override fun write(understood: Set<String>) {
            kept = understood
        }
    }

    @Test
    fun `a bubble comes back until understood`() {
        val memory = Memory()
        val tips = DiscoveryTips(memory)
        assertTrue(DiscoveryTip.entries.all(tips::isWanted))
        tips.understand(DiscoveryTip.AUTHOR)
        assertFalse(tips.isWanted(DiscoveryTip.AUTHOR))
        assertTrue(tips.isWanted(DiscoveryTip.NARRATOR))
        // The next launch reads it back.
        assertFalse(DiscoveryTips(memory).isWanted(DiscoveryTip.AUTHOR))
    }

    @Test
    fun `the two audio bubbles are understood together, the two locks apart`() {
        val tips = DiscoveryTips(Memory())
        tips.understand(DiscoveryTip.AWAIT_AUDIO_TO_ADD)
        tips.understand(DiscoveryTip.HIDE_SCANNED)
        assertFalse(tips.isWanted(DiscoveryTip.AWAIT_AUDIO))
        assertTrue(tips.isWanted(DiscoveryTip.AWAIT_TRANSLATION))
        assertTrue(tips.isWanted(DiscoveryTip.HIDE_IMPORTED))
        assertFalse(DiscoveryTips(null, isOn = false).isWanted(DiscoveryTip.SERIES))
    }

    @Test
    fun `a page beside another waits for the screen`() {
        val tips = DiscoveryTips(null)
        val page = Any()
        val other = Any()
        assertTrue(tips.take(page))
        assertFalse(tips.take(other))
        tips.release(other)
        assertSame(page, tips.holder)
        tips.release(page)
        assertTrue(tips.take(other))
    }

    @Test
    fun `what stopped being true is withdrawn where its button is`() {
        val anchor = DiscoveryTipAnchor()
        val frame = Rect(1f, 2f, 4f, 6f)
        anchor.place(DiscoveryTip.SERIES, frame)
        assertEquals(setOf(DiscoveryTip.SERIES), anchor.present)
        anchor.withdraw(DiscoveryTip.SERIES)
        assertTrue(anchor.present.isEmpty())
        assertEquals(DiscoveryTip.SERIES, anchor.withdrawn)
        // Kept: the bubble goes back into it.
        assertEquals(frame, anchor.frames[DiscoveryTip.SERIES])
    }

    private fun place(x: Int, y: Int, width: Int, height: Int, isInBar: Boolean = false, clearBar: Dp = 0.dp, bubble: Dp = 150.dp, screen: DpSize = DpSize(393.dp, 852.dp)) =
        DiscoveryTipPlacement.of(DpRect(x.dp, y.dp, (x + width).dp, (y + height).dp), bubble, screen, top = 103.dp, bottom = 83.dp, isInBar = isInBar, clearBar = clearBar)

    @Test
    fun `a bar button has its bubble under it, inside the screen`() {
        val place = place(330, 59, 44, 44, isInBar = true)
        assertEquals(DpOffset(73.dp, 107.dp), place.origin)
        assertFalse(place.isAbove)
        assertTrue(place.isTargetVisible)
        assertTrue(place.origin.x + place.arrowX <= 385.dp)
    }

    @Test
    fun `a button low on the screen has its bubble above`() {
        val place = place(20, 700, 120, 50)
        assertTrue(place.isAbove)
        assertEquals(DpOffset(8.dp, 546.dp), place.origin)
    }

    @Test
    fun `a button scrolled under a bar takes its bubble away, unless the bar is clear`() {
        assertFalse(place(20, 40, 120, 50).isTargetVisible)
        assertFalse(place(20, 760, 120, 50).isTargetVisible)
        assertTrue(place(20, 140, 120, 50).isTargetVisible)
        assertTrue(place(24, 60, 345, 44, clearBar = 50.dp).isTargetVisible)
        assertFalse(place(24, 20, 345, 44, clearBar = 50.dp).isTargetVisible)
    }

    @Test
    fun `a bubble that fits on neither side stays whole on the page`() {
        val place = place(20, 300, 120, 50, bubble = 420.dp)
        assertTrue(place.isAdrift)
        assertTrue(place.origin.y + 420.dp <= 761.dp)
        assertTrue(place.origin.y >= 103.dp)
    }

    @Test
    fun `a narrow window narrows the bubble`() {
        val place = place(240, 59, 44, 44, isInBar = true, screen = DpSize(300.dp, 600.dp))
        assertEquals(284.dp, place.width)
        assertEquals(8.dp, place.origin.x)
    }
}

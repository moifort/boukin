package com.polyforms.boukin.features.home

import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.home.components.organisms.RecommendationTake
import com.polyforms.boukin.shared.components.molecules.TakenState
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class HeroTakesTest {
    private val wish = RecommendationTake.Wish(ReleaseFormat.BOOK)

    @Test
    fun `a choice is said, then taken back in the order of the taps`() = runTest {
        val takes = HeroTakes(this)
        val sent = mutableListOf<RecommendationTake?>()
        takes.take("dune", wish) { sent += it; true }.join()
        assertEquals(TakenState.Wished, takes.state("dune", null))
        assertTrue(takes.isTakenHere("dune"))

        takes.take("dune", null) { sent += it; true }.join()
        // Over what the server still says of the book.
        assertNull(takes.state("dune", TakenState.Wished))
        assertEquals(listOf(wish, null), sent)
        assertTrue(takes.refusals.isEmpty())
    }

    @Test
    fun `a refusal gives the button back and counts`() = runTest {
        val takes = HeroTakes(this)
        takes.take("dune", wish) { false }.join()
        assertNull(takes.state("dune", null))
        assertEquals(1, takes.refusals["dune"])
    }

    @Test
    fun `a choice taken back before its refusal sends nothing more`() = runTest {
        val takes = HeroTakes(this)
        var isUndoSent = false
        val first = takes.take("dune", wish) { delay(5_000); false }
        advanceTimeBy(2_000)
        runCurrent()
        assertTrue(takes.isTakenHere("dune"))
        val undo = takes.take("dune", null) { isUndoSent = true; true }
        first.join()
        undo.join()
        assertFalse(isUndoSent)
        assertFalse(takes.isTakenHere("dune"))
        assertTrue(takes.refusals.isEmpty())
    }
}

package com.polyforms.boukin.features.scan

import com.polyforms.boukin.features.book.BookFixtures
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ScanDeskTest {
    private val client = object : ScanClient by ScanClient.live {
        override suspend fun lookUpTitle(title: String) = ScannedBook(recognized = true, title = title, authors = listOf("Frank Herbert"))
    }
    private val landed = ScanDesk.Landed.OfBook(BookFixtures.preview)

    /** A desk with a book under review. */
    private suspend fun reviewing(desk: ScanDesk): ScanSession {
        desk.begin(ScanStart.Title("Dune"), client = client)
        return desk.open!!.also { it.viewModel.lookUpTitle("Dune") }
    }

    @Test
    fun `a review put away is taken up again as it was left`() = runTest {
        val desk = ScanDesk()
        val session = reviewing(desk)
        val draft = session.viewModel.draft!!
        session.edits(draft).draft = draft.copy(title = "Dune, corrected")
        session.edits(draft).scrollOffset = 240

        assertTrue(desk.putAway(session.id))
        assertNull(desk.open)
        assertEquals(listOf("Dune, corrected"), desk.paused.map { it.cover?.title })

        desk.resume(session.id)
        assertSame(session, desk.open)
        assertTrue(desk.paused.isEmpty())
        assertEquals(240, session.edits(draft).scrollOffset)
    }

    @Test
    fun `a scan with no book yet ends rather than waits`() {
        val desk = ScanDesk()
        desk.begin(ScanStart.Camera, client = client)
        desk.putAway(desk.open!!.id)
        assertNull(desk.open)
        assertTrue(desk.paused.isEmpty())
    }

    @Test
    fun `the latest put away is in front and one is given up alone`() = runTest {
        val desk = ScanDesk()
        val first = reviewing(desk)
        desk.putAway(first.id)
        val second = reviewing(desk)
        desk.putAway(second.id)
        assertEquals(listOf(second.id, first.id), desk.paused.map { it.id })
        desk.dismiss(second.id)
        assertEquals(listOf(first.id), desk.paused.map { it.id })
    }

    @Test
    fun `nothing is taken up over an open scan`() = runTest {
        val desk = ScanDesk()
        val first = reviewing(desk)
        desk.putAway(first.id)
        val second = reviewing(desk)
        desk.resume(first.id)
        assertSame(second, desk.open)
        assertEquals(listOf(first.id), desk.paused.map { it.id })
    }

    // A photo slow to come down, chosen before the review was taken up.
    @Test
    fun `a scan begun over a review puts it away`() = runTest {
        val desk = ScanDesk()
        val session = reviewing(desk)
        desk.begin(ScanStart.Title("Hyperion"), client = client)
        assertNotSame(session, desk.open)
        assertEquals(listOf(session.id), desk.paused.map { it.id })
    }

    @Test
    fun `a book added ticks then leaves`() = runTest {
        val gate = CompletableDeferred<Unit>()
        val desk = ScanDesk(hold = { gate.await() })
        val session = reviewing(desk)
        launch { desk.land(landed, session.id) }
        runCurrent()
        assertNull(desk.open)
        assertEquals(listOf(session.id), desk.landings.map { it.id })
        gate.complete(Unit)
        runCurrent()
        assertTrue(desk.landings.isEmpty())
    }

    // Saved behind a review put away meanwhile, and after a newer scan opened.
    @Test
    fun `a late answer lands without closing the scan opened since`() = runTest {
        val gate = CompletableDeferred<Unit>()
        val desk = ScanDesk(hold = { gate.await() })
        val first = reviewing(desk)
        desk.putAway(first.id)
        val second = reviewing(desk)
        launch { desk.land(landed, first.id) }
        runCurrent()
        assertEquals(1, desk.landings.size)
        assertSame(second, desk.open)
        assertTrue(desk.paused.isEmpty())
        gate.complete(Unit)
    }

    @Test
    fun `an answer to a scan closed since leads nowhere`() = runTest {
        val desk = ScanDesk(hold = {})
        val session = reviewing(desk)
        desk.close(session.id)
        desk.land(landed, session.id)
        assertTrue(desk.landings.isEmpty())
        assertFalse(desk.close(session.id))
    }
}

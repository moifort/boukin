package com.polyforms.shiori.features.book

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.molecules.PageScroll
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BookPageDeskTest {
    private val desk = BookPageDesk()
    private val waiting get() = desk.paused.map { it.id }

    private fun page(id: String, offset: Int = 0, title: String = "Dune") = PutAwayPage(
        id,
        Book(id = "dune", title = title, authors = listOf("Frank Herbert"), status = ReadingStatus.TO_READ),
        PageScroll(offset),
    ) {}

    @Test
    fun `a page put away is taken up again where it was left`() {
        assertFalse(desk.putAway(page("dune", offset = 240)))
        assertNull(desk.open)

        desk.resume("dune")
        assertEquals("dune", desk.open?.id)
        assertEquals(240, desk.open?.scroll?.target)
        assertTrue(desk.paused.isEmpty())
    }

    @Test
    fun `the latest is in front and the oldest leaves for a fourth`() {
        listOf("a", "b", "c", "d").forEach { desk.putAway(page(it)) }
        assertEquals(listOf("d", "c", "b"), waiting)
    }

    @Test
    fun `a page put away twice comes to the front once`() {
        listOf("a", "b", "a").forEach { desk.putAway(page(it)) }
        assertEquals(listOf("a", "b"), waiting)
    }

    @Test
    fun `put away from inside a page taken up, both float`() {
        desk.putAway(page("saga"))
        desk.resume("saga")
        assertTrue(desk.putAway(page("volume")))
        assertNull(desk.open)
        assertEquals(listOf("volume", "saga"), waiting)
    }

    @Test
    fun `left by the back gesture the page floats, closed it is gone`() {
        desk.putAway(page("a"))
        desk.resume("a")
        desk.putAwayOpen()
        assertEquals(listOf("a"), waiting)

        desk.resume("a")
        desk.close("a")
        assertNull(desk.open)
        assertTrue(desk.paused.isEmpty())
    }

    @Test
    fun `nothing is taken up over a page open`() {
        desk.putAway(page("a"))
        desk.putAway(page("b"))
        desk.resume("a")
        desk.resume("b")
        assertEquals("a", desk.open?.id)
        assertEquals(listOf("b"), waiting)
    }

    @Test
    fun `one swiped away leaves the others`() {
        desk.putAway(page("a"))
        desk.putAway(page("b"))
        desk.dismiss("b")
        assertEquals(listOf("a"), waiting)
    }

    @Test
    fun `the page taken up, put away from its bar, floats once`() {
        desk.putAway(page("a"))
        desk.resume("a")
        assertTrue(desk.putAway(page("a")))
        assertEquals(listOf("a"), waiting)
    }

    @Test
    fun `put away from inside, the oldest leaves for both`() {
        listOf("a", "b", "c").forEach { desk.putAway(page(it)) }
        desk.resume("c")
        desk.putAway(page("d"))
        assertEquals(listOf("d", "c", "b"), waiting)
    }

    @Test
    fun `a cover picked on the page taken up floats with it`() {
        desk.putAway(page("a"))
        desk.update(page("a", title = "Unseen"))
        assertEquals(listOf("Dune"), desk.paused.map { it.cover.title })
        desk.resume("a")
        desk.update(page("b", title = "Another"))
        desk.update(page("a", title = "Picked"))
        desk.putAwayOpen()
        assertEquals(listOf("Picked"), desk.paused.map { it.cover.title })
    }

    @Test
    fun `closing another page leaves the one open`() {
        desk.putAway(page("a"))
        desk.resume("a")
        desk.close("b")
        assertEquals("a", desk.open?.id)
        assertTrue(desk.holds("a"))
        assertFalse(desk.holds("b"))
    }

    @Test
    fun `a page left at its top has nowhere to go back to`() {
        val scroll = PageScroll()
        scroll.restore()
        assertNull(scroll.target)
    }
}

package com.polyforms.shiori.shared.platform

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

/** An open menu keeps its rows where the reader aims, whatever the server answers meanwhile. */
class HeldMenuRowsTest {
    private fun item(title: String, checked: Boolean? = null) = MenuEntry.Item(title, checked = checked) {}
    private fun titles(rows: List<MenuEntry>) = rows.map { (it as? MenuEntry.Item)?.title }

    @Test
    fun `an edition to await, answered while the menu is open, does not slide Reprendre under Supprimer`() {
        val drawn = listOf(item("Offert par"), item("Ne pas partager"), item("Reprendre"), item("Supprimer"))
        val now = listOf(item("Offert par"), item("Guetter la traduction"), item("Ne pas partager"), item("Reprendre"), item("Supprimer"))
        assertEquals(titles(drawn), titles(heldMenuRows(drawn, now)))
    }

    @Test
    fun `a row gone meanwhile keeps its place too`() {
        val drawn = listOf(item("Guetter la traduction"), item("Abandonner"), item("Supprimer"))
        val now = listOf(item("Abandonner"), item("Supprimer"))
        assertEquals(titles(drawn), titles(heldMenuRows(drawn, now)))
    }

    @Test
    fun `a held row is said as it now stands`() {
        val ticked = item("Ne pas partager", checked = true)
        val drawn = listOf(item("Ne pas partager", checked = false), item("Supprimer"))
        assertSame(ticked, heldMenuRows(drawn, listOf(item("Guetter"), ticked, item("Supprimer")))[0])
        assertSame(ticked, heldMenuRows(drawn, listOf(ticked, item("Supprimer")))[0])
    }

    @Test
    fun `two sections naming a row alike keep each its own`() {
        val book = item("À lire")
        val audio = item("À lire")
        val drawn = listOf(MenuEntry.Header("Livre"), item("À lire"), MenuEntry.Divider, MenuEntry.Header("Livre audio"), item("À lire"))
        val now = listOf(MenuEntry.Header("Livre"), item("En cours"), book, MenuEntry.Divider, MenuEntry.Header("Livre audio"), audio)
        val held = heldMenuRows(drawn, now)
        assertSame(book, held[1])
        assertSame(audio, held[4])
    }

    @Test
    fun `rows that come after them all are taken in`() {
        val now = listOf(item("À lire"), item("Déjà lu"))
        assertEquals(now, heldMenuRows(listOf(item("À lire")), now))
        assertEquals(now, heldMenuRows(emptyList(), now))
    }
}

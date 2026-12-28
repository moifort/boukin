package com.polyforms.shiori.features.discover

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.components.organisms.carried
import com.polyforms.shiori.features.discover.components.organisms.taken
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.organisms.AddMenuSection
import com.polyforms.shiori.shared.components.organisms.HiddenTick
import com.polyforms.shiori.shared.components.organisms.addMenuEntries
import com.polyforms.shiori.shared.platform.MenuEntry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** « Ne pas partager » at the head of every menu that takes a book. */
class HiddenTickTest {
    private fun items(sections: List<AddMenuSection>, tick: HiddenTick) =
        addMenuEntries(sections, tick) { _, _ -> }.filterIsInstance<MenuEntry.Item>()

    @Test
    fun headsAMenuThatTakesABookAndStaysOpen() {
        var ticked = false
        val sections = AddMenuSection.of(listOf(BookFormat.BOOK), listOf(ReleaseFormat.BOOK), emptyList())
        val head = items(sections, HiddenTick(ticked) { ticked = it }).first()
        assertEquals("lock", head.symbol)
        assertFalse(head.dismisses)
        head.action()
        assertTrue(ticked)
    }

    @Test
    fun ticked_theWishRowIsIdleAndTheOthersAreNot() {
        val sections = AddMenuSection.of(listOf(BookFormat.BOOK), listOf(ReleaseFormat.BOOK), emptyList())
        val entries = items(sections, HiddenTick(true) {})
        assertFalse(entries.last().enabled)
        assertTrue(entries.dropLast(1).all { it.enabled })
    }

    @Test
    fun aMenuThatOnlyWishesHasNoTickAndKeepsItsWish() {
        val sections = AddMenuSection.of(emptyList(), listOf(ReleaseFormat.BOOK), listOf(ReleaseFormat.AUDIOBOOK))
        val entries = items(sections, HiddenTick(true) {})
        assertEquals(2, entries.size)
        assertTrue(entries.all { it.enabled })
    }

    @Test
    fun theDraftKeepsWhatTheTickSays() {
        val draft = BookDraft("Hyperion").taken(BookFormat.BOOK, ReadingStatus.TO_READ, hidden = true)
        assertTrue(draft.hidden)
        assertTrue(draft.carried(BookFormat.AUDIOBOOK).hidden)
        assertTrue(draft.completedBy(BookDraft("Hyperion")).hidden)
        assertFalse(BookDraft("Hyperion").taken(BookFormat.BOOK, ReadingStatus.TO_READ, hidden = false).hidden)
    }
}

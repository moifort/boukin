package com.polyforms.shiori.shared

import com.polyforms.shiori.Absence
import com.polyforms.shiori.features.listening.AudiblePlayer
import com.polyforms.shiori.shared.services.AppSupportGate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Instant

/** What the app leaves asleep: the network after a glance elsewhere, the player's clock out of sight. */
class BatteryEfficiencyTest {
    private val now = Instant.parse("2026-12-25T10:00:00Z")

    @Test
    fun `a return reloads only after a minute away`() {
        assertFalse(Absence.callsForReload(null, now))
        assertFalse(Absence.callsForReload(now.minusSeconds(59), now))
        assertTrue(Absence.callsForReload(now.minusSeconds(60), now))
    }

    @Test
    fun `the supported build is asked at most once an hour`() {
        assertTrue(AppSupportGate.isDue(null, now))
        assertFalse(AppSupportGate.isDue(now.minusSeconds(3599), now))
        assertTrue(AppSupportGate.isDue(now.minusSeconds(3600), now))
    }

    @Test
    fun `the player's clock follows what is on screen`() {
        fun pace(playing: Boolean = true, played: Boolean = true, background: Boolean = false, full: Boolean = false) =
            AudiblePlayer.tickSeconds(playing, played, background, full)
        assertNull(pace(playing = false, full = true))
        assertEquals(1L, pace(full = true))
        assertEquals(15L, pace())
        assertNull(pace(background = true))
        assertNull(pace(background = true, full = true))
        // Until the first sound is told to the server, even behind another app.
        assertEquals(1L, pace(played = false, background = true))
    }

    @Test
    fun `a cover's effect keeps one file per cover and per effect`() {
        val folder = File("effects")
        val store = CoverEffectStore(folder, "https://covers.test/a.jpg")
        assertEquals(store.file("Backdrop@1x1"), CoverEffectStore(folder, "https://covers.test/a.jpg").file("Backdrop@1x1"))
        assertNotEquals(store.file("Backdrop@1x1"), store.file("Melt@300x450"))
        assertNotEquals(store.file("Backdrop@1x1"), CoverEffectStore(folder, "https://covers.test/b.jpg").file("Backdrop@1x1"))
    }
}

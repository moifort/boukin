package com.polyforms.shiori.features.settings

import com.polyforms.shiori.shared.components.AppAppearance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The appearance the reader gives the app: the iOS `AppAppearanceTests`. */
class AppAppearanceTest {
    @Test
    fun `the app follows the phone unless asked otherwise`() {
        assertEquals(AppAppearance.SYSTEM, AppAppearance.kept(null))
        assertNull(AppAppearance.SYSTEM.isDark)
        assertEquals(false, AppAppearance.LIGHT.isDark)
        assertEquals(true, AppAppearance.DARK.isDark)
    }

    /** Kept on the phone under these names: renaming one loses the choice. */
    @Test
    fun `the names kept on the phone never change`() {
        assertEquals(listOf("system", "light", "dark"), AppAppearance.entries.map { it.stored })
        assertEquals("app-appearance", AppAppearance.STORAGE_KEY)
        for (appearance in AppAppearance.entries) assertEquals(appearance, AppAppearance.kept(appearance.stored))
        assertEquals(AppAppearance.SYSTEM, AppAppearance.kept("sepia"))
    }
}

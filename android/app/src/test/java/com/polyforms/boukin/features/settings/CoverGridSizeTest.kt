package com.polyforms.boukin.features.settings

import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.components.CoverGridSize
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The size the reader gives the grids of covers: the iOS `CoverGridSizeTests`. */
class CoverGridSizeTest {
    @Test
    fun `a reader who chose nothing keeps five covers to a row`() {
        assertEquals(CoverGridSize.STANDARD, CoverGridSize.kept(null))
        assertEquals(5, CoverGridSize.STANDARD.columns)
        assertEquals(3, CoverGridSize.STANDARD.pickerColumns)
        assertEquals(1f, CoverGridSize.STANDARD.footScale, 0f)
        assertEquals(1f, CoverGridSize.STANDARD.pickerScale, 0f)
    }

    @Test
    fun `each notch of the slider draws bigger covers`() {
        assertEquals(listOf(7, 5, 3, 2), CoverGridSize.entries.map { it.columns })
        val tiles = CoverGridSize.entries.map { it.tile(412.dp).value }
        assertEquals(tiles.sorted(), tiles)
        assertEquals(tiles.size, tiles.distinct().size)
        assertEquals(80.8f, CoverGridSize.STANDARD.tile(412.dp).value, 0.01f)
    }

    @Test
    fun `a notch gives its size back`() {
        for (size in CoverGridSize.entries) assertEquals(size, CoverGridSize.at(size.step))
        assertEquals(CoverGridSize.SMALL, CoverGridSize.at(-1))
        assertEquals(CoverGridSize.EXTRA_LARGE, CoverGridSize.at(9))
    }

    /** Kept on the phone under these names: renaming one loses the choice. */
    @Test
    fun `the names kept on the phone never change`() {
        assertEquals(listOf("small", "standard", "large", "extraLarge"), CoverGridSize.entries.map { it.stored })
        assertEquals("cover-grid-size", CoverGridSize.STORAGE_KEY)
        for (size in CoverGridSize.entries) assertEquals(size, CoverGridSize.kept(size.stored))
        assertEquals(CoverGridSize.STANDARD, CoverGridSize.kept("huge"))
    }

    @Test
    fun `an image to pick never runs past its column`() {
        assertEquals(96f, CoverGridSize.STANDARD.pickerImage(96.dp, 380.dp).value, 0.01f)
        // The narrowest phones, where four frames and their gaps would not hold.
        for (size in CoverGridSize.entries) {
            val taken = (size.pickerImage(96.dp, 288.dp) + 8.dp) * size.pickerColumns + CoverGridSize.PICKER_SPACING * (size.pickerColumns - 1)
            assertTrue("$size takes $taken", taken.value <= 288.01f)
        }
    }
}

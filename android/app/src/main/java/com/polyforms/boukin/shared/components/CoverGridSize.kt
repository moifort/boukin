package com.polyforms.boukin.shared.components

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.L

/**
 * How big the covers stand in every grid of covers, chosen in the settings and kept on the phone:
 * the books, the pile, the wishlist, the same three at a friend's, a year enlarged and the pages
 * that pick a cover or a portrait. The cards of the series and the genres keep their own size.
 *
 * Read through [LocalCoverGridSize], set once at the app's root.
 */
enum class CoverGridSize(
    /** The name it is kept under: changing one loses the reader's choice. */
    val stored: String,
    /** The covers to a row, edge to edge. */
    val columns: Int,
    /** The images to a row on the pages that pick one, spaced out. */
    val pickerColumns: Int,
    /** How much an image of those pages grows with its column. */
    val pickerScale: Float,
    /** How much a cover's foot, its stars or its line, grows with the cover. */
    val footScale: Float,
) {
    SMALL("small", columns = 7, pickerColumns = 4, pickerScale = 0.7f, footScale = 0.75f),
    STANDARD("standard", columns = 5, pickerColumns = 3, pickerScale = 1f, footScale = 1f),
    LARGE("large", columns = 3, pickerColumns = 2, pickerScale = 1.55f, footScale = 1.5f),
    EXTRA_LARGE("extraLarge", columns = 2, pickerColumns = 2, pickerScale = 1.55f, footScale = 2f);

    val label: String
        get() = when (this) {
            SMALL -> L("Petite")
            STANDARD -> L("Normale")
            LARGE -> L("Grande")
            EXTRA_LARGE -> L("Très grande")
        }

    /** Its notch on the settings' slider. */
    val step: Int get() = ordinal

    /** A cover's width in a grid that wide. */
    fun tile(width: Dp): Dp = maxOf(1.dp, (width - SPACING * (columns - 1)) / columns)

    /** An image's width on a page that picks one, never past its column, whose frame takes 4 dp on each side. */
    fun pickerImage(width: Dp, room: Dp): Dp {
        val column = (room - PICKER_SPACING * (pickerColumns - 1)) / pickerColumns
        return maxOf(1.dp, minOf(width * pickerScale, column - 8.dp))
    }

    companion object {
        /** Where the reader's choice is kept. */
        const val STORAGE_KEY = "cover-grid-size"

        /** Between two covers. */
        val SPACING = 2.dp

        /** Between two images of a page that picks one. */
        val PICKER_SPACING = 14.dp

        /** The size at a notch, the nearest one past either end. */
        fun at(step: Int): CoverGridSize = entries[step.coerceIn(0, entries.lastIndex)]

        /** The size kept under a name; five covers to a row for a reader who chose nothing. */
        fun kept(stored: String?): CoverGridSize = entries.firstOrNull { it.stored == stored } ?: STANDARD
    }
}

/** The size the reader gave the grids of covers. */
val LocalCoverGridSize = staticCompositionLocalOf { CoverGridSize.STANDARD }

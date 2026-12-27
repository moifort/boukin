package com.polyforms.shiori.shared.components.molecules

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.platform.MenuEntry
import com.polyforms.shiori.shared.platform.ToolbarMenuButton

/**
 * The "…" of a list of books to import: tick them all or none, and keep them all from friends at
 * once. One menu for the shelf photo, Kindle, Audible and Goodreads, so the four lists read the
 * same. [sharesNothing]: every book of the list is locked, the entry is ticked. [canShareNothing]
 * false greys the entry: the list brings no book to keep from friends. The iOS `ImportOptionsMenu`.
 */
@Composable
fun ImportOptionsMenu(
    sharesNothing: Boolean,
    canShareNothing: Boolean = true,
    onSelectAll: () -> Unit,
    onDeselectAll: () -> Unit,
    onShareNothing: (Boolean) -> Unit,
) {
    ToolbarMenuButton(
        L("Options"),
        "ellipsis",
        listOf(
            MenuEntry.Item(L("Tout sélectionner"), action = onSelectAll),
            MenuEntry.Item(L("Tout désélectionner"), action = onDeselectAll),
            MenuEntry.Divider,
            MenuEntry.Item(L("Ne rien partager"), "lock", checked = sharesNothing, enabled = canShareNothing) { onShareNothing(!sharesNothing) },
        ),
    )
}

@Preview(showBackground = true)
@Composable
private fun ImportOptionsMenuPreview() = PreviewSurface {
    ImportOptionsMenu(sharesNothing = true, onSelectAll = {}, onDeselectAll = {}, onShareNothing = {})
}

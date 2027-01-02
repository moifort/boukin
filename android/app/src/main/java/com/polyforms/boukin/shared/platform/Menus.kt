package com.polyforms.boukin.shared.platform

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import com.polyforms.boukin.shared.components.atoms.ShelfFilterLabel
import com.polyforms.boukin.shared.components.styles.glass
import com.polyforms.boukin.shared.components.styles.plainClickable
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol

/** One entry of a menu, as SwiftUI's `Button(title, systemImage:)` inside a `Menu`. */
sealed interface MenuEntry {
    data class Item(
        val title: String,
        val symbol: String? = null,
        val destructive: Boolean = false,
        val checked: Boolean? = null,
        /** A second, quieter line under the title, as a SwiftUI menu row draws its subtitle. */
        val subtitle: String? = null,
        /** Drawn but idle: a choice already made, as a SwiftUI button `.disabled`. */
        val enabled: Boolean = true,
        /** False keeps the menu open for a second tap, as SwiftUI's `.menuActionDismissBehavior(.disabled)`. */
        val dismisses: Boolean = true,
        val action: () -> Unit,
    ) : MenuEntry

    data object Divider : MenuEntry

    /** A section's title over its entries, as a SwiftUI `Section("Livre")` inside a `Menu`. */
    data class Header(val title: String) : MenuEntry
}

/**
 * The rows of an open menu. A server's answer landing while the reader aims must not slide another
 * row under their finger: the rows [drawn] at the opening keep their places, each said as [now] says
 * it (a tick, an idle row), and what is new waits for the next opening, unless it comes after them all.
 */
internal fun heldMenuRows(drawn: List<MenuEntry>, now: List<MenuEntry>): List<MenuEntry> {
    val drawnKeys = menuRowKeys(drawn)
    val nowKeys = menuRowKeys(now)
    if (nowKeys.take(drawnKeys.size) == drawnKeys) return now
    val latest = nowKeys.zip(now).toMap()
    return drawn.mapIndexed { index, row -> latest[drawnKeys[index]] ?: row }
}

/** What tells a row from the others: its section, its title, its rank among those named alike. */
private data class MenuRowKey(val section: String?, val title: String?, val rank: Int)

private fun menuRowKeys(rows: List<MenuEntry>): List<MenuRowKey> {
    val seen = mutableMapOf<Pair<String?, String?>, Int>()
    var section: String? = null
    return rows.map { row ->
        if (row is MenuEntry.Header) section = row.title
        val name = section to (row as? MenuEntry.Item)?.title
        val rank = seen.getOrDefault(name, 0)
        seen[name] = rank + 1
        MenuRowKey(name.first, name.second, rank)
    }
}

/**
 * The entries of a menu, drawn in a dropdown. As iOS's menus, the checkmark column exists only
 * while some entry is checked, and then for every entry: the titles always share one left edge,
 * whether the menu is a picker or a list of actions holding one unchecked toggle.
 */
@Composable
fun MenuEntries(entries: List<MenuEntry>, expanded: Boolean, onDismiss: () -> Unit) {
    val drawn = remember(expanded) { entries }
    val rows = if (expanded) heldMenuRows(drawn, entries) else entries
    val checkColumn = rows.any { it is MenuEntry.Item && it.checked == true }
    DropdownMenu(expanded, onDismiss, containerColor = Boukin.colors.secondaryGroupedBackground) {
        rows.forEach { entry ->
            when (entry) {
                MenuEntry.Divider -> HorizontalDivider(color = Boukin.colors.separator)
                is MenuEntry.Header -> Text(
                    entry.title,
                    style = Boukin.type.footnote,
                    color = Boukin.colors.secondaryLabel,
                    modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp),
                )
                is MenuEntry.Item -> DropdownMenuItem(
                    text = {
                        Column {
                            Text(entry.title, color = if (entry.destructive) Boukin.colors.red else Boukin.colors.label)
                            entry.subtitle?.let { Text(it, style = Boukin.type.footnote, color = Boukin.colors.secondaryLabel) }
                        }
                    },
                    leadingIcon = if (checkColumn) {
                        { Icon(Symbol("checkmark"), null, Modifier.size(18.dp), tint = if (entry.checked == true) Boukin.colors.label else androidx.compose.ui.graphics.Color.Transparent) }
                    } else {
                        null
                    },
                    trailingIcon = entry.symbol?.let { symbol ->
                        { Icon(Symbol(symbol), null, Modifier.size(20.dp), tint = if (entry.destructive) Boukin.colors.red else Boukin.colors.label) }
                    },
                    enabled = entry.enabled,
                    onClick = {
                        if (entry.dismisses) onDismiss()
                        entry.action()
                    },
                )
            }
        }
    }
}

/** A round glass toolbar button that opens a menu: the `…` of a page. */
@Composable
fun ToolbarMenuButton(title: String, symbol: String, entries: List<MenuEntry>, modifier: Modifier = Modifier) {
    var expanded by remember { mutableStateOf(false) }
    Box(modifier) {
        ToolbarIconButton(title, symbol) { expanded = true }
        MenuEntries(entries, expanded) { expanded = false }
    }
}


/** A glass capsule naming the filter in force, opening a menu of the others. */
@Composable
fun ToolbarFilterMenu(symbol: String, title: String, entries: List<MenuEntry>, modifier: Modifier = Modifier) {
    var expanded by remember { mutableStateOf(false) }
    Box(modifier) {
        Box(
            Modifier.height(44.dp).clip(CircleShape).glass(CircleShape).plainClickable { expanded = true }.padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center,
        ) {
            CompositionLocalProvider(LocalContentColor provides Boukin.colors.label) { ShelfFilterLabel(symbol, title) }
        }
        MenuEntries(entries, expanded) { expanded = false }
    }
}

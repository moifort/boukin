package com.polyforms.shiori.features.settings.components.organisms

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.settings.components.pages.SettingsRow
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.AppAppearance
import com.polyforms.shiori.shared.components.styles.SegmentedControl
import com.polyforms.shiori.shared.components.styles.ShioriDivider

/** « Apparence »: the phone's own, light or dark, three buttons on the row, the chosen one named under the title. */
@Composable
fun AppearanceRow(appearance: AppAppearance, onSelect: (AppAppearance) -> Unit) {
    val haptics = LocalHapticFeedback.current
    val buttons: @Composable (Modifier) -> Unit = { modifier ->
        SegmentedControl(
            AppAppearance.entries,
            appearance,
            { it.label },
            {
                if (it != appearance) {
                    haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                    onSelect(it)
                }
            },
            modifier.width(136.dp).testTag("settings-appearance"),
            symbol = { it.symbol },
        )
    }
    // At the largest text sizes the buttons go under the title, which keeps its width.
    val isStacked = LocalDensity.current.fontScale > 1.4f
    Column {
        SettingsRow(
            "circle.lefthalf.filled",
            L("Apparence"),
            appearance.label,
            divider = !isStacked,
            trailing = { if (!isStacked) buttons(Modifier) },
            onClick = null,
        )
        if (isStacked) {
            buttons(Modifier.padding(start = 16.dp, bottom = 12.dp))
            ShioriDivider(Modifier.padding(start = 16.dp))
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun AppearanceRowPreview() = PreviewSurface {
    var appearance by remember { mutableStateOf(AppAppearance.SYSTEM) }
    AppearanceRow(appearance) { appearance = it }
}

@Preview(showBackground = true, fontScale = 2f)
@Composable
private fun AppearanceRowLargeTextPreview() = PreviewSurface(dark = true) { AppearanceRow(AppAppearance.DARK) {} }

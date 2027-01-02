package com.polyforms.boukin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinTheme
import com.polyforms.boukin.shared.platform.NavigationStack

/**
 * What every component's `@Preview` draws in: the app's theme, a navigator for the parts
 * that push, and the grouped background, as the iOS previews sit on the system's. The
 * values come from [DebugFixtures], never from the server.
 */
@Composable
fun PreviewSurface(dark: Boolean = false, content: @Composable () -> Unit) {
    BoukinTheme(dark = dark) {
        NavigationStack {
            Box(Modifier.background(Boukin.colors.groupedBackground)) { content() }
        }
    }
}

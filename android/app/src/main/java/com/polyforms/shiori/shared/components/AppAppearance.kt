package com.polyforms.shiori.shared.components

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import com.polyforms.shiori.shared.L

/**
 * The appearance the reader gave the app, chosen in the settings and kept on the phone: the phone's
 * own unless they asked for light or dark. Set at the app's root, so its sheets follow. The widgets
 * follow the phone.
 */
enum class AppAppearance(
    /** The name it is kept under: changing one loses the reader's choice. */
    val stored: String,
    val symbol: String,
    /** Null leaves it to the phone. */
    val isDark: Boolean?,
) {
    SYSTEM("system", "iphone", isDark = null),
    LIGHT("light", "sun.max.fill", isDark = false),
    DARK("dark", "moon.fill", isDark = true);

    val label: String
        get() = when (this) {
            SYSTEM -> L("Système")
            LIGHT -> L("Clair")
            DARK -> L("Sombre")
        }

    companion object {
        /** Where the reader's choice is kept. */
        const val STORAGE_KEY = "app-appearance"

        /** The appearance kept under a name; the phone's own for a reader who chose nothing. */
        fun kept(stored: String?): AppAppearance = entries.firstOrNull { it.stored == stored } ?: SYSTEM
    }
}

/** The appearance the reader gave the app. */
val LocalAppAppearance = staticCompositionLocalOf { AppAppearance.SYSTEM }

/** Whether the app is drawn dark: the reader's choice, else the phone's. Never `isSystemInDarkTheme()` alone, which knows no choice. */
@Composable
@ReadOnlyComposable
fun isAppInDarkTheme(): Boolean = LocalAppAppearance.current.isDark ?: isSystemInDarkTheme()

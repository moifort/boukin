package com.polyforms.boukin.shared

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.shared.components.AppAppearance
import com.polyforms.boukin.shared.components.CoverGridSize

/**
 * How the reader asked the app to be drawn, kept on the phone with no server field: it belongs to a
 * screen, not to an account. Handed to the pages by `MainActivity`, through CompositionLocals.
 */
object DisplayChoices {
    private val preferences get() = AppContext.get().getSharedPreferences("shiori", Context.MODE_PRIVATE)

    var gridSize by mutableStateOf(CoverGridSize.kept(preferences.getString(CoverGridSize.STORAGE_KEY, null)))
        private set

    var appearance by mutableStateOf(AppAppearance.kept(preferences.getString(AppAppearance.STORAGE_KEY, null)))
        private set

    fun keep(appearance: AppAppearance) {
        if (appearance == this.appearance) return
        this.appearance = appearance
        preferences.edit().putString(AppAppearance.STORAGE_KEY, appearance.stored).apply()
    }

    fun keep(size: CoverGridSize) {
        if (size == gridSize) return
        gridSize = size
        preferences.edit().putString(CoverGridSize.STORAGE_KEY, size.stored).apply()
    }
}

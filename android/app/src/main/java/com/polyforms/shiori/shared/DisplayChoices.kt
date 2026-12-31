package com.polyforms.shiori.shared

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.components.CoverGridSize

/**
 * How the reader asked the app to be drawn, kept on the phone with no server field: it belongs to a
 * screen, not to an account. Handed to the pages by `MainActivity`, through CompositionLocals.
 */
object DisplayChoices {
    private val preferences get() = AppContext.get().getSharedPreferences("shiori", Context.MODE_PRIVATE)

    var gridSize by mutableStateOf(CoverGridSize.kept(preferences.getString(CoverGridSize.STORAGE_KEY, null)))
        private set

    fun keep(size: CoverGridSize) {
        if (size == gridSize) return
        gridSize = size
        preferences.edit().putString(CoverGridSize.STORAGE_KEY, size.stored).apply()
    }
}

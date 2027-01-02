package com.polyforms.boukin.features.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.polyforms.boukin.features.library.LibraryClient
import com.polyforms.boukin.features.library.ShelfQuery
import com.polyforms.boukin.features.settings.components.pages.CoverGridSizePage
import com.polyforms.boukin.features.settings.components.pages.GRID_PREVIEW_COUNT
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.DisplayChoices
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.CoverGridSize
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.reportError
import kotlinx.coroutines.delay

/**
 * « Taille des grilles », connected: the choice kept on the phone, which the app's root hands to
 * every grid, and the reader's latest books to show it on.
 */
@Composable
fun CoverGridSizeScreen(client: LibraryClient = LibraryClient.live) {
    // The notch the slider stands on, kept once it rests: every grid of the app redraws at a new
    // size, which would fall in the middle of the preview's animation.
    var picked by remember { mutableStateOf<CoverGridSize?>(null) }
    var books by remember { mutableStateOf<List<Book>>(emptyList()) }
    fun keep() {
        picked?.let { DisplayChoices.keep(it) }
        picked = null
    }
    LaunchedEffect(picked) {
        if (picked == null) return@LaunchedEffect
        delay(600)
        keep()
    }
    // Left for another app, or for another page, before the slider rested.
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { keep() }
    DisposableEffect(Unit) { onDispose { keep() } }
    LaunchedEffect(client) {
        books = try {
            client.shelf(ShelfQuery(), GRID_PREVIEW_COUNT, null).books
        } catch (failure: Exception) {
            if (isCancellation(failure)) throw failure
            // Unread, the preview keeps its blank covers: the choice works without them.
            reportError(failure)
            emptyList()
        }
    }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        CoverGridSizePage(picked ?: DisplayChoices.gridSize, books) { picked = it }
        ScreenBar(title = L("Taille des grilles"))
    }
}

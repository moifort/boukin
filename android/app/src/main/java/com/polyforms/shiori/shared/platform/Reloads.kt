package com.polyforms.shiori.shared.platform

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import com.polyforms.shiori.LocalTabIsShown
import com.polyforms.shiori.shared.DataChanges
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

/**
 * Reads the screen again at each notice: at once when its tab is the one shown, the moment the
 * reader comes back to it otherwise. A single edit, or a return to the front, then sends one tab's
 * requests rather than those of every tab the reader is not looking at.
 */
@Composable
fun <T> ReloadsOnNotice(notices: Flow<T>, reload: suspend () -> Unit) {
    val scope = rememberCoroutineScope()
    val isShown = LocalTabIsShown.current
    val shownNow by rememberUpdatedState(isShown)
    val latest by rememberUpdatedState(reload)
    var isPending by remember { mutableStateOf(false) }
    LaunchedEffect(notices) { notices.collect { if (shownNow) latest() else isPending = true } }
    LaunchedEffect(isShown) {
        if (!isShown || !isPending) return@LaunchedEffect
        isPending = false
        // Not tied to this effect: a tab left again before the answer still takes it.
        scope.launch { latest() }
    }
}

/** Reads the screen again whenever the library changed on the server. */
@Composable
fun ReloadsOnDataChange(reload: suspend () -> Unit) = ReloadsOnNotice(DataChanges.notices, reload)

/**
 * Reads the screen again when anything at all may have moved: a return to the front, an import.
 * An edit that names what it touched is left to the pages it concerns.
 */
@Composable
fun ReloadsOnWideChange(reload: suspend () -> Unit) {
    val wide = remember { DataChanges.notices.filter { it == null } }
    ReloadsOnNotice(wide, reload)
}

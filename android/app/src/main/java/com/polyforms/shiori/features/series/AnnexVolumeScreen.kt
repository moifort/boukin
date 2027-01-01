package com.polyforms.shiori.features.series

import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.book.OpensBookPeople
import com.polyforms.shiori.features.book.PutsAway
import com.polyforms.shiori.features.series.components.pages.AnnexVolume
import com.polyforms.shiori.features.series.components.pages.AnnexVolumePage
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.platform.LocalTakenUpPage
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator

/** An annex volume of a saga on its page, connected: closed once it is added. */
@Composable
fun AnnexVolumeScreen(
    annex: AnnexVolume,
    /** The cover picked here, drawn at once; kept when the page is put away. */
    drawnCover: MutableState<String?> = remember(annex) { mutableStateOf(null) },
    /** Says why it was refused, null once it is in. */
    onAdd: suspend (ReadingStatus, BookFormat, Boolean) -> String?,
) {
    val navigator = currentNavigator
    val isTakenUp = LocalTakenUpPage.current != null
    var cover by drawnCover
    var addFailed by remember { mutableStateOf<String?>(null) }
    val book = annex.book.copy(coverURL = cover ?: annex.book.coverURL)
    OpensBookPeople {
    PutsAway("annex-${annex.author}-${annex.id}", book, page = { AnnexVolumeScreen(annex, drawnCover, onAdd) }) {
        AnnexVolumePage(annex, book, onEditionCover = { cover = it }) { status, format, hidden ->
            if (isTakenUp) {
                // The saga's page is not behind it any more to say a refusal.
                val refusal = onAdd(status, format, hidden)
                if (refusal != null) addFailed = refusal else navigator.pop()
            } else {
                // Nothing to wait for once a choice is made: the page closes at once and the volume
                // takes its place among the reader's behind it.
                navigator.pop()
                onAdd(status, format, hidden)
            }
        }
    }
    }
    addFailed?.let { ShioriAlert(L("Ajout impossible"), it, onDismiss = { addFailed = null }) }
}

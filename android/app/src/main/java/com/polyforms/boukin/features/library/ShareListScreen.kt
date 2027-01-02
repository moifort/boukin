package com.polyforms.boukin.features.library

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.library.components.pages.ShareListAction
import com.polyforms.boukin.features.library.components.pages.ShareListPage
import com.polyforms.boukin.shared.platform.BoukinSheet
import com.polyforms.boukin.shared.platform.shareText

/**
 * The share sheet of one of the reader's lists, connected: its message, read before it is handed to
 * the system's sheet.
 */
@Composable
fun ShareListScreen(list: ShareList, onDismiss: () -> Unit, client: ShareListClient = ShareListClient.live) {
    val context = LocalContext.current
    val model = remember(list) { ShareListViewModel(list, client) }
    BoukinSheet(onDismiss) { _ ->
        LaunchedEffect(model) { model.load() }
        ShareListPage(model.list, model.message, Modifier.fillMaxWidth().height(680.dp), model.failed) { action ->
            when (action) {
                ShareListAction.SHARE -> model.message?.let { context.shareText(it.text) }
                ShareListAction.RETRY -> model.load()
            }
        }
    }
}

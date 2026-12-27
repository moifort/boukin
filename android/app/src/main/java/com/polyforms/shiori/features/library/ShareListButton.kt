package com.polyforms.shiori.features.library

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton

/** "Partager" in the bar of a list's own page, connected: opens the share sheet of that list. */
@Composable
fun ShareListButton(list: ShareList, modifier: Modifier = Modifier, client: ShareListClient = ShareListClient.live) {
    var isSharing by remember { mutableStateOf(false) }
    ToolbarIconButton(L("Partager"), "square.and.arrow.up", modifier.testTag("share-lists")) { isSharing = true }
    if (isSharing) ShareListScreen(list, { isSharing = false }, client)
}

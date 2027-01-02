package com.polyforms.boukin.shared.components.molecules

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton

/**
 * Closes the page and leaves its cover floating over the app. Set by the screen of a book page; null
 * where nothing holds the pages put away, and the bar then draws no button for it.
 */
val LocalPutAwayPage = compositionLocalOf<(() -> Unit)?> { null }

/** The system's own picture in picture symbol. */
const val PUT_AWAY_SYMBOL = "pip.enter"

/** « Réduire la fiche » in the bar of every book page, first of the bar's trailing buttons. */
@Composable
fun PutAwayToolbarItem() {
    val putAway = LocalPutAwayPage.current ?: return
    ToolbarIconButton(L("Réduire la fiche"), PUT_AWAY_SYMBOL, Modifier.testTag("book-put-away"), onClick = putAway)
}

@Preview(showBackground = true)
@Composable
private fun PutAwayToolbarItemPreview() = PreviewSurface {
    CompositionLocalProvider(LocalPutAwayPage provides {}) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PutAwayToolbarItem()
            ToolbarIconButton(L("Ajouter aux favoris"), "heart") {}
        }
    }
}

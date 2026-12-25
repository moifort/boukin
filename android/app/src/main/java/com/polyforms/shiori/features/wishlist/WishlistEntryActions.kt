package com.polyforms.shiori.features.wishlist

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.discover.AwaitedEditionScreen
import com.polyforms.shiori.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.launch

/**
 * Carries out what a cover of the wishlist asked for on a screen that is not the wishlist: its page
 * pushed, or the book taken off the list. The change notice then reloads the screens that draw it.
 */
@Composable
fun rememberWishlistActions(client: WishlistClient = WishlistClient.live): (WishlistEntryAction) -> Unit {
    val scope = rememberCoroutineScope()
    val navigator = currentNavigator
    var errorMessage by remember { mutableStateOf<String?>(null) }

    fun perform(work: suspend () -> Unit) {
        scope.launch {
            try {
                work()
            } catch (error: Exception) {
                if (isCancellation(error)) throw error
                errorMessage = reportError(error)
            }
        }
    }

    errorMessage?.let { ShioriAlert(L("Action impossible"), it, onDismiss = { errorMessage = null }) }
    return { action ->
        when (action) {
            is WishlistEntryAction.OpenWish -> navigator.push { WishScreen(action.wish) }
            is WishlistEntryAction.OpenEdition -> navigator.push { AwaitedEditionScreen(action.edition) }
            is WishlistEntryAction.DropWish -> perform { client.remove(action.wish.id) }
            is WishlistEntryAction.DropEdition -> perform { client.stopAwaiting(action.edition.id) }
        }
    }
}

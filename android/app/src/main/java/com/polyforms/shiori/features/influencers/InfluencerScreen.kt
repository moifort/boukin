package com.polyforms.shiori.features.influencers

import com.polyforms.shiori.features.people.LocalKnownPeople
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import com.polyforms.shiori.features.authors.components.organisms.PersonActionsMenu
import com.polyforms.shiori.features.authors.components.organisms.PersonMenuAction
import com.polyforms.shiori.features.authors.components.pages.PortraitPickerSheet
import com.polyforms.shiori.features.book.BookScreen
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.influencers.components.pages.InfluencerAction
import com.polyforms.shiori.features.influencers.components.pages.InfluencerDetailPage
import com.polyforms.shiori.features.influencers.components.pages.InfluencerEditSheet
import com.polyforms.shiori.features.library.LibraryClient
import com.polyforms.shiori.features.library.LibraryDestinationScreen
import com.polyforms.shiori.features.library.rememberBookQuickActions
import com.polyforms.shiori.features.wishlist.WishlistApi
import com.polyforms.shiori.features.wishlist.rememberWishlistActions
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.AsyncToolbarButton
import com.polyforms.shiori.shared.components.molecules.GeneratingPillHost
import com.polyforms.shiori.shared.components.styles.IconGesture
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.iconGesture
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ReloadsOnNotice
import com.polyforms.shiori.shared.platform.ScreenBar
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/** The influencer a recommendation opens: the name it gives them, which the page is asked by and titled with while it loads. */
data class InfluencerDestination(val name: String)

private enum class InfluencerSheet { EDIT, PORTRAIT }

/**
 * An influencer's page, connected. The bar carries the heart and, for an account the reader scanned a
 * post of, the "…" menu correcting it, as a narrator's does.
 */
@Composable
fun InfluencerScreen(name: String, client: InfluencersClient = InfluencersClient.live, library: LibraryClient = LibraryClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember(name) { InfluencerViewModel(name, client) }
    val navigator = currentNavigator
    val uri = LocalUriHandler.current
    var sheet by remember { mutableStateOf<InfluencerSheet?>(null) }
    val quick = rememberBookQuickActions(library) { destination -> navigator.push { LibraryDestinationScreen(destination, library) } }
    val wishlistAction = rememberWishlistActions()

    LaunchedEffect(name) {
        viewModel.load()
        viewModel.buildCatalogueIfAwaiting()
    }
    // A page loaded without a picture says so too: only one not loaded says nothing.
    val known = LocalKnownPeople.current
    val page = viewModel.page
    LaunchedEffect(page != null, page?.avatarURL) { if (page != null) known?.keepPicture(page.avatarURL, viewModel.name) }
    ReloadsOnDataChange { viewModel.load() }
    ReloadsOnNotice(WishlistApi.didChange) { viewModel.load() }
    ReloadsOnNotice(AwaitedApi.didChange) { viewModel.load() }

    Box(Modifier.fillMaxSize().background(Shiori.colors.groupedBackground)) {
        InfluencerDetailPage(viewModel.name, viewModel.page, viewModel.isLoading, viewModel.errorMessage) { action ->
            when (action) {
                is InfluencerAction.OpenBook -> navigator.push {
                    BookScreen(action.book.id, onChanged = { scope.launch { viewModel.load() } }, onDeleted = { scope.launch { viewModel.load() } }, seed = action.book)
                }
                is InfluencerAction.Menu -> quick(action.book, action.action)
                is InfluencerAction.Wishlist -> wishlistAction(action.action)
                // A phone without a browser has nowhere to open it.
                is InfluencerAction.OpenLink -> runCatching { uri.openUri(action.link.url) }
                InfluencerAction.Refresh -> viewModel.load()
            }
        }
        GeneratingPillHost(viewModel.isCataloguing)
        ScreenBar(title = if (viewModel.page == null) viewModel.name else null) {
            if (page != null) {
                AsyncToolbarButton(
                    if (viewModel.isFavorite) L("Retirer des préférés") else L("Préféré"),
                    if (viewModel.isFavorite) "heart.fill" else "heart",
                    Modifier.iconGesture(IconGesture.BEAT, viewModel.isFavorite),
                    showsRing = false,
                ) { viewModel.toggleFavorite() }
                // Only an account the reader scanned a post of: a name typed by hand is corrected on the book.
                if (page.isCorrectable) {
                    PersonActionsMenu { action ->
                        sheet = when (action) {
                            PersonMenuAction.EDIT -> InfluencerSheet.EDIT
                            PersonMenuAction.PORTRAIT -> InfluencerSheet.PORTRAIT
                        }
                    }
                }
            }
        }
    }

    when (sheet) {
        InfluencerSheet.EDIT -> viewModel.page?.let { page ->
            InfluencerEditSheet(page.biography, page.accounts, { sheet = null }) { viewModel.correct(it) }
        }
        InfluencerSheet.PORTRAIT -> PortraitPickerSheet(
            viewModel.page?.initial ?: "",
            viewModel.portraitChoices,
            viewModel.portraitChoicesFailed,
            onLoad = viewModel::loadPortraitChoices,
            onDismiss = { sheet = null },
        ) { viewModel.correct(InfluencerCorrection(avatarURL = it.url)) }
        null -> Unit
    }
    val error = viewModel.errorMessage
    if (error != null && viewModel.page != null) ShioriAlert(L("Action impossible"), error, onDismiss = { viewModel.errorMessage = null })
}

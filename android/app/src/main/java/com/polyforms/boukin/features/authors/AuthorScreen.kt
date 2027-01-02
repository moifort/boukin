package com.polyforms.boukin.features.authors

import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.discoveryTipTarget
import com.polyforms.boukin.features.discover.ReleaseItem
import com.polyforms.boukin.features.discover.AnnouncedVolumeScreen
import com.polyforms.boukin.shared.components.styles.IconGesture
import com.polyforms.boukin.shared.components.styles.iconGesture
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.authors.components.organisms.PersonActionsMenu
import com.polyforms.boukin.features.authors.components.organisms.PersonMenuAction
import com.polyforms.boukin.features.authors.components.pages.AuthorAction
import com.polyforms.boukin.features.authors.components.pages.AuthorDetailPage
import com.polyforms.boukin.features.authors.components.pages.PersonEditSheet
import com.polyforms.boukin.features.authors.components.pages.PortraitPickerSheet
import com.polyforms.boukin.features.book.BookScreen
import com.polyforms.boukin.features.library.LibraryClient
import com.polyforms.boukin.features.library.LibraryDestinationScreen
import com.polyforms.boukin.features.library.rememberBookQuickActions
import com.polyforms.boukin.features.series.SeriesScreen
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.AsyncToolbarButton
import com.polyforms.boukin.shared.components.molecules.GeneratingPillHost
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ReloadsOnDataChange
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

private enum class AuthorSheet { EDIT, PORTRAIT }

/** An author's page, connected: loads it, opens what it links to, corrects it. */
@Composable
fun AuthorScreen(
    key: String,
    name: String,
    isOffered: Boolean = false,
    client: AuthorsClient = AuthorsClient.live,
    library: LibraryClient = LibraryClient.live,
) {
    val scope = rememberCoroutineScope()
    val viewModel = remember(key) { AuthorViewModel(key, name, isOffered, client, scope) }
    val navigator = currentNavigator
    var sheet by remember { mutableStateOf<AuthorSheet?>(null) }
    val quick = rememberBookQuickActions(library) { destination -> navigator.push { LibraryDestinationScreen(destination, library) } }

    LaunchedEffect(key) {
        viewModel.load()
        viewModel.buildCatalogueIfAwaiting()
    }
    ReloadsOnDataChange { viewModel.load() }

    DiscoveryTipHost(listOf(DiscoveryTip.AUTHOR), Modifier.background(Boukin.colors.groupedBackground)) {
        AuthorDetailPage(viewModel.page, viewModel.isLoading, viewModel.errorMessage, name = name) { action ->
            when (action) {
                is AuthorAction.OpenBook -> navigator.push {
                    BookScreen(action.book.id, onChanged = { scope.launch { viewModel.load() } }, onDeleted = { scope.launch { viewModel.load() } }, seed = action.book)
                }
                is AuthorAction.OpenSeries -> navigator.push { SeriesScreen(action.seriesId, action.proposal) }
                is AuthorAction.OpenVolume -> navigator.push { AnnouncedVolumeScreen(action.volume.saga, action.volume.volume) }
                is AuthorAction.OpenWork -> navigator.push {
                    AuthorWorkScreen(
                        action.work,
                        ReleaseItem.AuthorWork(key, action.work.title),
                        viewModel.page?.author?.name ?: viewModel.name,
                        // Taken from here, it leaves the rail.
                        onChanged = { scope.launch { viewModel.load() } },
                    )
                }
                is AuthorAction.Menu -> quick(action.book, action.action)
                AuthorAction.Refresh -> viewModel.load()
            }
        }
        GeneratingPillHost(viewModel.isGenerating)
        ScreenBar(title = if (viewModel.page == null) viewModel.name else null) {
            val page = viewModel.page
            if (page != null) {
                AsyncToolbarButton(
                    if (viewModel.isFavorite) L("Retirer des préférés") else L("Préféré"),
                    if (viewModel.isFavorite) "heart.fill" else "heart",
                    Modifier.discoveryTipTarget(if (page.keepsABook) listOf(DiscoveryTip.AUTHOR) else emptyList()).iconGesture(IconGesture.BEAT, viewModel.isFavorite),
                    showsRing = false,
                ) { viewModel.toggleFavorite() }
                if (page.author.bookCount > 0) {
                    PersonActionsMenu { action ->
                        sheet = when (action) {
                            PersonMenuAction.EDIT -> AuthorSheet.EDIT
                            PersonMenuAction.PORTRAIT -> AuthorSheet.PORTRAIT
                        }
                    }
                }
            }
        }
    }

    when (sheet) {
        AuthorSheet.EDIT -> viewModel.page?.let { page ->
            PersonEditSheet(page.facts, { sheet = null }) { viewModel.correct(it) }
        }
        AuthorSheet.PORTRAIT -> PortraitPickerSheet(
            viewModel.page?.author?.initials ?: "",
            viewModel.portraitChoices,
            viewModel.portraitChoicesFailed,
            onLoad = viewModel::loadPortraitChoices,
            onDismiss = { sheet = null },
        ) { viewModel.correct(PersonCorrection(portraitURL = it.url)) }
        null -> Unit
    }
    val error = viewModel.errorMessage
    if (error != null && viewModel.page != null) BoukinAlert(L("Action impossible"), error, onDismiss = { viewModel.errorMessage = null })
}

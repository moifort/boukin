package com.polyforms.boukin.features.narrators

import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.discoveryTipTarget
import com.polyforms.boukin.shared.components.styles.IconGesture
import com.polyforms.boukin.shared.components.styles.iconGesture
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.polyforms.boukin.features.authors.PersonCorrection
import com.polyforms.boukin.features.authors.components.organisms.PersonActionsMenu
import com.polyforms.boukin.features.authors.components.organisms.PersonMenuAction
import com.polyforms.boukin.features.authors.components.pages.PersonEditSheet
import com.polyforms.boukin.features.authors.components.pages.PortraitPickerSheet
import com.polyforms.boukin.features.book.BookScreen
import com.polyforms.boukin.features.library.LibraryClient
import com.polyforms.boukin.features.library.LibraryDestinationScreen
import com.polyforms.boukin.features.library.rememberBookQuickActions
import com.polyforms.boukin.features.narrators.components.pages.NarratorAction
import com.polyforms.boukin.features.narrators.components.pages.NarratorDetailPage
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

private enum class NarratorSheet { EDIT, PORTRAIT }

/** A narrator's page, connected. */
@Composable
fun NarratorScreen(key: String, name: String, client: NarratorsClient = NarratorsClient.live, library: LibraryClient = LibraryClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember(key) { NarratorViewModel(key, name, client, scope) }
    val navigator = currentNavigator
    var sheet by remember { mutableStateOf<NarratorSheet?>(null) }
    val quick = rememberBookQuickActions(library) { destination -> navigator.push { LibraryDestinationScreen(destination, library) } }

    LaunchedEffect(key) {
        viewModel.load()
        viewModel.buildCatalogueIfAwaiting()
    }
    ReloadsOnDataChange { viewModel.load() }

    DiscoveryTipHost(listOf(DiscoveryTip.NARRATOR), Modifier.background(Boukin.colors.groupedBackground)) {
        NarratorDetailPage(viewModel.page, viewModel.isLoading, viewModel.errorMessage, name = name) { action ->
            when (action) {
                is NarratorAction.OpenBook -> navigator.push {
                    BookScreen(action.book.id, onChanged = { scope.launch { viewModel.load() } }, onDeleted = { scope.launch { viewModel.load() } }, seed = action.book)
                }
                is NarratorAction.OpenSeries -> navigator.push { SeriesScreen(action.seriesId) }
                is NarratorAction.OpenWork -> navigator.push {
                    com.polyforms.boukin.features.authors.AuthorWorkScreen(
                        action.work,
                        com.polyforms.boukin.features.discover.ReleaseItem.NarratorWork(key, action.work.title),
                        action.work.author ?: "",
                        // Taken from here, it leaves the rail.
                        onChanged = { scope.launch { viewModel.load() } },
                    )
                }
                is NarratorAction.Menu -> quick(action.book, action.action)
                NarratorAction.Refresh -> viewModel.load()
            }
        }
        GeneratingPillHost(viewModel.isCataloguing)
        ScreenBar(title = if (viewModel.page == null) viewModel.name else null) {
            val page = viewModel.page
            if (page != null) {
                AsyncToolbarButton(
                    if (viewModel.isFavorite) L("Retirer des préférés") else L("Préféré"),
                    if (viewModel.isFavorite) "heart.fill" else "heart",
                    Modifier.discoveryTipTarget(if (page.keepsABook) listOf(DiscoveryTip.NARRATOR) else emptyList()).iconGesture(IconGesture.BEAT, viewModel.isFavorite),
                    showsRing = false,
                ) { viewModel.toggleFavorite() }
                if (page.bookCount > 0) {
                    PersonActionsMenu { action ->
                        sheet = when (action) {
                            PersonMenuAction.EDIT -> NarratorSheet.EDIT
                            PersonMenuAction.PORTRAIT -> NarratorSheet.PORTRAIT
                        }
                    }
                }
            }
        }
    }

    when (sheet) {
        NarratorSheet.EDIT -> viewModel.page?.let { page ->
            PersonEditSheet(page.facts, { sheet = null }) { viewModel.correct(it) }
        }
        NarratorSheet.PORTRAIT -> PortraitPickerSheet(
            viewModel.page?.initials ?: "",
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

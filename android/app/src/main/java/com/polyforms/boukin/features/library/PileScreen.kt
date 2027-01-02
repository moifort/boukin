package com.polyforms.boukin.features.library

import com.polyforms.boukin.features.series.SeriesOpening
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.library.components.pages.PileAction
import com.polyforms.boukin.features.library.components.pages.PilePage
import com.polyforms.boukin.features.series.SeriesClient
import com.polyforms.boukin.features.series.SeriesShelfViewModel
import com.polyforms.boukin.features.series.keeps
import com.polyforms.boukin.features.discover.AnnouncedVolumeScreen
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.PushedScrollAwayBar
import com.polyforms.boukin.shared.platform.ReloadsOnDataChange
import com.polyforms.boukin.shared.platform.rememberScrollAwayState
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/** The pile to read, connected. */
@Composable
fun PileScreen(view: ShelvesView = ShelvesView(), client: LibraryClient = LibraryClient.live, seriesClient: SeriesClient = SeriesClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { PileViewModel(client, scope, view) }
    val series = remember { SeriesShelfViewModel(seriesClient, scope) }
    val navigator = currentNavigator
    fun open(destination: LibraryDestination) = navigator.push { LibraryDestinationScreen(destination, client) }
    val quick = rememberBookQuickActions(client, ::open)

    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    LaunchedEffect(Unit) { series.loadOnAppear() }
    ReloadsOnDataChange {
        scope.launch { viewModel.load() }
        scope.launch { series.load() }
    }

    // The view the pile was opened in, its genre pill left to the lists.
    fun openedView(): ShelvesView = if (viewModel.shownGenres.isNotEmpty()) viewModel.view.copy(genre = null) else viewModel.view

    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        PilePage(
            viewModel.pile,
            series.upNext.filter { viewModel.shownView.keeps(it) },
            viewModel.shownGenres,
            viewModel.view.genre,
            viewModel.isLoading,
            viewModel.errorMessage,
            shownGenre = viewModel.shownGenre,
        ) { action ->
            when (action) {
                is PileAction.OpenBook -> open(LibraryDestination.BookPage(action.book))
                is PileAction.OpenSeries -> open(LibraryDestination.Series(action.series.seriesId, SeriesOpening.of(action.series)))
                is PileAction.SelectGenre -> viewModel.select(action.genre)
                is PileAction.Menu -> quick(action.book, action.action)
                is PileAction.OpenVolume -> navigator.push { AnnouncedVolumeScreen(action.volume.saga, action.volume.volume) }
                // The genre picked on the pile follows into its lists; a genre page keeps its own.
                is PileAction.OpenBooks -> navigator.push { PileBooksScreen(openedView(), viewModel.view.genre, action.reason, client) }
                PileAction.OpenSeriesShelf -> navigator.push { PileSeriesScreen(openedView(), viewModel.view.genre) }
                PileAction.Refresh -> {
                    scope.launch { series.load() }
                    viewModel.load()
                }
            }
        }
        PushedScrollAwayBar(bar)
    }
}

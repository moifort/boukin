package com.polyforms.boukin.features.series

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.series.components.pages.SeriesShelfAction
import com.polyforms.boukin.features.book.BookScreen
import com.polyforms.boukin.features.discover.AnnouncedVolumeScreen
import com.polyforms.boukin.features.series.components.pages.SeriesShelfPage
import com.polyforms.boukin.features.series.components.pages.SetAsideSeriesPage
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.PushedScrollAwayBar
import com.polyforms.boukin.shared.platform.ReloadsOnDataChange
import com.polyforms.boukin.shared.platform.rememberScrollAwayState
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/** The Library's sagas, connected. */
@Composable
fun SeriesShelfScreen(filter: SeriesShelfFilter = SeriesShelfFilter.ALL, client: SeriesClient = SeriesClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { SeriesShelfViewModel(client, scope, filter) }
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    ReloadsOnDataChange { viewModel.load() }
    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        SeriesShelfPage(
            viewModel.upNext,
            viewModel.releases,
            viewModel.filters,
            viewModel.filter,
            viewModel.filtered,
            viewModel.isLoading,
            viewModel.errorMessage,
        ) { action ->
            when (action) {
                is SeriesShelfAction.OpenSeries -> navigator.push { SeriesScreen(action.series.seriesId, opening = SeriesOpening.of(action.series)) }
                is SeriesShelfAction.OpenBook -> navigator.push { BookScreen(action.book.id, seed = action.book) }
                is SeriesShelfAction.OpenVolume -> navigator.push { AnnouncedVolumeScreen(action.volume.saga, action.volume.volume) }
                is SeriesShelfAction.SelectFormat, is SeriesShelfAction.SelectStatus -> Unit
                is SeriesShelfAction.SelectFilter -> viewModel.filter = action.filter
                is SeriesShelfAction.Follow -> viewModel.follow(action.series)
                is SeriesShelfAction.Unfollow -> viewModel.unfollow(action.series)
                SeriesShelfAction.Refresh -> viewModel.load()
            }
        }
        PushedScrollAwayBar(bar)
    }
}

/** The sagas set aside, connected. */
@Composable
fun SetAsideSeriesScreen(client: SeriesClient = SeriesClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { SeriesShelfViewModel(client, scope) }
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    ReloadsOnDataChange { viewModel.load() }
    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        SetAsideSeriesPage(
            viewModel.setAside,
            viewModel.isLoading,
            onOpen = { navigator.push { SeriesScreen(it.seriesId, opening = SeriesOpening.of(it)) } },
            onFollow = { scope.launch { viewModel.follow(it) } },
        )
        PushedScrollAwayBar(bar)
    }
}

package com.polyforms.boukin.features.search

import com.polyforms.boukin.features.series.SeriesOpening
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import com.polyforms.boukin.features.book.BookScreen
import com.polyforms.boukin.features.search.components.pages.LibrarySearchPage
import com.polyforms.boukin.features.search.components.pages.SearchAction
import com.polyforms.boukin.features.series.SeriesScreen
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.currentNavigator

/** The Search tab, connected. */
@Composable
fun LibrarySearchScreen(index: LibrarySearchIndex = LibrarySearchIndex.shared, client: LibrarySearchClient = LibrarySearchClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { LibrarySearchViewModel(index, client, scope) }
    val navigator = currentNavigator
    LaunchedEffect(Unit) { viewModel.appear() }
    LaunchedEffect(navigator.depth) { if (navigator.depth == 0) viewModel.refreshViewed() }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        LibrarySearchPage(
            viewModel.query,
            viewModel::type,
            viewModel.filter,
            viewModel.results,
            viewModel.recentSearches,
            viewModel.recentlyViewed,
            viewModel.covers,
            viewModel.isPreparing,
            viewModel.failed,
            viewModel.isSearching,
        ) { action ->
            when (action) {
                is SearchAction.OpenBook -> {
                    viewModel.opened()
                    navigator.push { BookScreen(action.book.id, seed = action.book) }
                }
                is SearchAction.OpenSeries -> {
                    viewModel.opened()
                    navigator.push { SeriesScreen(action.hit.id, opening = SeriesOpening(action.hit.name, action.hit.authors.joinToString(", "), action.hit.books.take(3))) }
                }
                SearchAction.ToggleFavorites -> viewModel.toggleFavorites()
                is SearchAction.Select -> viewModel.select(action.status)
                SearchAction.ClearFilter -> viewModel.clearFilter()
                is SearchAction.UseRecent -> viewModel.useRecent(action.recent)
                SearchAction.ClearRecentSearches -> viewModel.clearRecentSearches()
                SearchAction.Retry -> viewModel.retry()
            }
        }
    }
}

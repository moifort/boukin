package com.polyforms.shiori.features.home

import com.polyforms.shiori.features.genre.GenreScreen
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.WindowInsets
import com.polyforms.shiori.features.home.components.pages.GenreInsightsPage
import com.polyforms.shiori.features.home.components.pages.GenreMeasureButton
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import androidx.compose.ui.graphics.Color
import com.polyforms.shiori.features.home.components.pages.StatisticsAction
import com.polyforms.shiori.features.home.components.pages.StatisticsPage
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.pageEndRoom
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.features.book.BookScreen
import com.polyforms.shiori.features.library.LibraryRequest
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ScreenBar
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError

/**
 * The statistics, from the line of figures under the home screen's hero: the dashboard's figures
 * in full, and the years read, a cover per book, drawn from their snapshot and refreshed when the
 * page opens. The genres open the genres read, a cover its book, both pushed on the statistics' stack.
 */
@Composable
fun HomeStatisticsScreen(dashboard: Dashboard?, onShowLibrary: (LibraryRequest) -> Unit, model: StatisticsViewModel) {
    val navigator = currentNavigator
    LaunchedEffect(Unit) { model.loadYears() }
    ReloadsOnDataChange { model.loadYears() }
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (dashboard != null) {
            StatisticsPage(dashboard, model.years) { action ->
                when (action) {
                    is StatisticsAction.ShowLibrary -> onShowLibrary(action.request)
                    StatisticsAction.OpenGenres -> navigator.push { GenreInsightsScreen(model) }
                    is StatisticsAction.OpenBook -> navigator.push { BookScreen(action.book.id, card = action.book) }
                }
            }
        } else {
            CircularProgressIndicator(Modifier.align(Alignment.Center))
        }
        // Said by the hero's own label: the bar holds the back button alone.
        ScreenBar(title = "")
    }
}

/**
 * The genre page: opens on the figures it showed last and hands them to [GenreInsightsPage],
 * refreshed on opening. Reloads on any write, as the dashboard does — the server works them out
 * from the library on each read.
 */
@Composable
fun GenreInsightsScreen(model: StatisticsViewModel) {
    val navigator = currentNavigator
    var percentages by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { model.loadGenres() }
    // The covers come from the statistics' years, read already when the page is opened from there.
    LaunchedEffect(Unit) { if (model.years == null) model.loadYears() }
    ReloadsOnDataChange { model.loadGenres() }
    // Dark in both schemes: the statistics' wall continues behind the genres.
    ShioriTheme(dark = true) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            val shown = model.genres
            val failure = model.genresError
            when {
                shown != null -> GenreInsightsPage(shown, model.years?.flatMap { it.books }.orEmpty(), percentages) { genre -> navigator.push { GenreScreen(genre) } }
                failure != null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { FailureState(L("Genres indisponibles"), failure) { model.loadGenres() } }
                else -> CircularProgressIndicator(Modifier.align(Alignment.Center))
            }
            // The page scrolls under the bar: black fades in behind its buttons and title.
            Box(
                Modifier.fillMaxWidth().height(WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 72.dp)
                    .background(Brush.verticalGradient(listOf(Color.Black, Color.Black.copy(alpha = 0.85f), Color.Transparent))),
            )
            ScreenBar(title = L("Genres lus")) {
                val readCount = shown?.readCount ?: 0
                if (readCount > 0) GenreMeasureButton(readCount, percentages) { percentages = !percentages }
            }
        }
    }
}

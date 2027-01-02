package com.polyforms.boukin.features.series.components.pages

import com.polyforms.boukin.shared.platform.pageEndRoom
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.platform.LargeTitle
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Row
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/** The sagas the reader stopped following, with a way back. */
@Composable
fun SetAsideSeriesPage(series: List<FollowedSeries>, isLoading: Boolean, onOpen: (FollowedSeries) -> Unit, onFollow: (FollowedSeries) -> Unit) {
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = pageEndRoom()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            LargeTitle(L("Non suivies"))
            SetAsideExplanation()
            SeriesGrid(series, { null }, onOpen, onFollow = onFollow)
        }
        if (series.isEmpty() && isLoading) CircularProgressIndicator(Modifier.align(Alignment.Center))
        else if (series.isEmpty()) com.polyforms.boukin.shared.components.molecules.EmptyState(
            "square.stack", L("Aucune série"), L("Toutes vos séries sont suivies."), Modifier.align(Alignment.Center),
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun SetAsideSeriesPagePreview() = PreviewSurface {
    SetAsideSeriesPage(DebugFixtures.followedSeries, isLoading = false, onOpen = {}, onFollow = {})
}

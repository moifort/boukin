package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.R

/**
 * What stands behind the home screen before the first book: a wall of bold covers, sharp under the
 * status bar and melting below into their own colours. It fills the screen edge to edge and stays
 * put while the page scrolls over it, so no edge of the page ever shows under it.
 *
 * One image baked by `scripts/bake-empty-wall.swift`, blur included, so the page never runs a live
 * blur. Filled from the top: a wider screen crops the foot, never the covers.
 */
@Composable
fun HomeEmptyWall(modifier: Modifier = Modifier) {
    Image(
        painterResource(R.drawable.empty_home_wall),
        null,
        modifier.fillMaxSize(),
        contentScale = ContentScale.Crop,
        alignment = Alignment.TopCenter,
    )
}

@Preview(showBackground = true)
@Composable
private fun HomeEmptyWallPreview() = PreviewSurface { HomeEmptyWall() }

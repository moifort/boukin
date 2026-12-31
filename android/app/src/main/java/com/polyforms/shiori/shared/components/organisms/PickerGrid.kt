package com.polyforms.shiori.shared.components.organisms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.components.CoverGridSize
import com.polyforms.shiori.shared.components.LocalCoverGridSize

/**
 * The images of a page that picks one, spaced out, as many to a row as the reader's grid size asks
 * ([CoverGridSize]). `tile` draws one, given how wide its image stands: [width] grown with the column.
 */
@Composable
fun <T> PickerGrid(choices: List<T>, width: Dp, modifier: Modifier = Modifier, tile: @Composable (choice: T, width: Dp) -> Unit) {
    val gridSize = LocalCoverGridSize.current
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val image = gridSize.pickerImage(width, maxWidth)
        Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
            choices.chunked(gridSize.pickerColumns).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(CoverGridSize.PICKER_SPACING)) {
                    row.forEach { choice ->
                        Box(Modifier.weight(1f), contentAlignment = Alignment.TopCenter) { tile(choice, image) }
                    }
                    repeat(gridSize.pickerColumns - row.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun PickerGridPreview() = PreviewSurface {
    PickerGrid(DebugFixtures.reading, 96.dp) { book, width -> BookCover(book, width, showsAudioTag = false) }
}

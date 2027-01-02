package com.polyforms.boukin.shared.components.atoms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol

/** The small heart after a name the reader hearted, in a list of people: in the text's own colour, as every mark is off a cover. */
@Composable
fun FavoriteHeart(modifier: Modifier = Modifier) {
    Icon(Symbol("heart.fill"), L("Préféré"), modifier.size(13.dp), tint = Boukin.colors.label)
}

@Preview(showBackground = true)
@Composable
private fun FavoriteHeartPreview() = PreviewSurface {
    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("@lecturesdelea", style = Boukin.type.title3, color = Boukin.colors.label)
        FavoriteHeart()
    }
}

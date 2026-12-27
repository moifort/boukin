package com.polyforms.shiori.shared.components.atoms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol

/**
 * Says a book put forward comes from the reader's own wish list: the bookmark of its lists, then
 * "Liste d'envies". In the colour of the text around it.
 */
@Composable
fun WishlistLine(style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    val side = with(LocalDensity.current) { style.fontSize.toDp() }
    Row(
        modifier.testTag("wishlist-line").semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Symbol("bookmark"), null, Modifier.size(side), tint = color)
        Text(L("Liste d'envies"), style = style, color = color)
    }
}

@Preview(showBackground = true)
@Composable
private fun WishlistLinePreview() = PreviewSurface {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        WishlistLine(Shiori.type.subheadline, Shiori.colors.label)
        WishlistLine(Shiori.type.caption, Shiori.colors.label)
    }
}

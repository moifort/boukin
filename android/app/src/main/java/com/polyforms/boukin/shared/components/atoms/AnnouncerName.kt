package com.polyforms.boukin.shared.components.atoms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.components.styles.Boukin

/**
 * Who announces a book to come, in plain text after its card's tags: the platform or the publishing
 * house, "Audible", "Bragelonne".
 */
@Composable
fun AnnouncerName(name: String, modifier: Modifier = Modifier) {
    Text(name, modifier, style = Boukin.type.caption, color = Color.White.copy(alpha = 0.75f), maxLines = 1, overflow = TextOverflow.Ellipsis)
}

@Preview(showBackground = true)
@Composable
private fun AnnouncerNamePreview() = PreviewSurface(dark = true) {
    Box(Modifier.background(Color.Black).padding(16.dp)) { AnnouncerName("Bragelonne") }
}

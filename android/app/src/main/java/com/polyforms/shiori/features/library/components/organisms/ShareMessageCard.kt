package com.polyforms.shiori.features.library.components.organisms

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.library.ShareMessage
import com.polyforms.shiori.shared.components.styles.Shiori

/**
 * A list's message as the friend gets it, read before it is sent: the genres bold and the formats in
 * italics, as WhatsApp draws its asterisks and underscores, the site's link apart.
 */
@Composable
fun ShareMessageCard(message: ShareMessage, modifier: Modifier = Modifier) {
    val lines = remember(message) { message.text.split("\n") }
    val shape = RoundedCornerShape(18.dp)
    LazyColumn(
        modifier.fillMaxWidth().clip(shape).background(Shiori.colors.secondaryGroupedBackground),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        items(lines) { line ->
            val genre = line.enclosed('*')
            val format = line.enclosed('_')
            Text(
                // An empty line keeps its height.
                genre ?: format ?: line.ifEmpty { " " },
                Modifier.fillMaxWidth(),
                style = Shiori.type.subheadline.copy(
                    fontWeight = if (genre != null) FontWeight.Bold else null,
                    fontStyle = if (format != null) FontStyle.Italic else null,
                ),
                color = if (line == ShareMessage.SITE_URL) Shiori.colors.secondaryLabel else Shiori.colors.label,
            )
        }
    }
}

/** The text between a mark opening and closing the line. */
private fun String.enclosed(mark: Char): String? = if (length > 2 && first() == mark && last() == mark) substring(1, length - 1) else null

@Preview(showBackground = true)
@Composable
private fun ShareMessageCardPreview() = PreviewSurface {
    ShareMessageCard(ShareMessage.loved(DebugFixtures.reading + DebugFixtures.toRead, emptyList()), Modifier.height(460.dp))
}

package com.polyforms.boukin.features.authors.components.organisms

import com.polyforms.boukin.shared.components.molecules.heroBarEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.components.styles.Boukin

/**
 * An author's or a narrator's page while its first answer is on its way: who they are is already
 * known from the row or the line that opened it, so the hero stands where it will — their initials,
 * their name — over a loader for the rest, rather than a blank page.
 */
@Composable
fun PersonLoadingHero(
    name: String,
    portraitSize: Dp = 160.dp,
    /** What stands under the disc, when it is not the name its initials are taken from: a handle with its "@". */
    title: String = name,
) {
    Column(
        Modifier.fillMaxSize().heroBarEdge().verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        AuthorAvatar(initialsOf(name), null, Modifier.padding(top = 128.dp).shadow(18.dp, CircleShape), size = portraitSize)
        Text(title, Modifier.fillMaxWidth().padding(horizontal = 20.dp), style = Boukin.type.title, color = Boukin.colors.label, textAlign = TextAlign.Center)
        CircularProgressIndicator(Modifier.padding(top = 28.dp))
    }
}

/** The first letter of the first and last words, as the page's own hero. */
private fun initialsOf(name: String): String {
    val words = name.split(" ").filter { it.isNotEmpty() }
    val ends = if (words.size > 1) listOf(words.first(), words.last()) else words
    return ends.mapNotNull { it.firstOrNull()?.toString() }.joinToString("").uppercase()
}

@Preview(showBackground = true)
@Composable
private fun PersonLoadingHeroPreview() = PreviewSurface { PersonLoadingHero("Robin Hobb") }

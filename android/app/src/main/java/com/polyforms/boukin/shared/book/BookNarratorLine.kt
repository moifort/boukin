package com.polyforms.boukin.shared.book

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin

/**
 * Who reads a recording, and the way to their page, as [BookAuthorLine] leads to the author's. Draws
 * nothing for a book nobody reads aloud.
 */
@Composable
fun BookNarratorLine(book: Book, modifier: Modifier = Modifier, onOpen: ((PersonDestination) -> Unit)? = null) {
    val narrators = book.narratorLine ?: return
    BookPeopleLine(
        L("Lu par %@", narrators),
        book.narratorDestinations,
        "music.mic",
        Boukin.type.caption,
        0.7f,
        maxLines = 1,
        tag = "book-narrator-link",
        hint = L("Ouvre la fiche du narrateur"),
        modifier = modifier,
        onOpen = onOpen,
    )
}

@Preview(showBackground = true)
@Composable
private fun BookNarratorLinePreview() = PreviewSurface {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        BookNarratorLine(previewBookWithPeople(narrators = listOf("Frédéric Kneip")))
        BookNarratorLine(previewBookWithPeople(narrators = listOf("Frédéric Kneip"))) {}
        BookNarratorLine(previewBookWithPeople(narrators = listOf("Michael Kramer", "Kate Reading"))) {}
    }
}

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
 * The authors of a book over its colours, and the way to their page: one author opens at once,
 * several offer the choice. Set the same on every book's page and on the home's hero.
 */
@Composable
fun BookAuthorLine(book: Book, modifier: Modifier = Modifier, onOpen: ((PersonDestination) -> Unit)? = null) = BookPeopleLine(
    book.authorLine,
    book.authorDestinations,
    "author",
    Boukin.type.subheadline,
    0.85f,
    maxLines = 2,
    tag = "book-author-link",
    hint = L("Ouvre la fiche de l'auteur"),
    modifier = modifier,
    onOpen = onOpen,
)

@Preview(showBackground = true)
@Composable
private fun BookAuthorLinePreview() = PreviewSurface {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        BookAuthorLine(previewBookWithPeople())
        BookAuthorLine(previewBookWithPeople()) {}
        BookAuthorLine(previewBookWithPeople(authors = listOf("Terry Pratchett", "Neil Gaiman"))) {}
    }
}

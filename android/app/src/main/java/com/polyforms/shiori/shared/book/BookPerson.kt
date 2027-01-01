package com.polyforms.shiori.shared.book

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.heroInk
import com.polyforms.shiori.shared.components.styles.plainClickable

/** Somebody a book's hero names and leads to: who wrote it, who reads it. */
sealed interface BookPerson {
    data class Author(val person: PersonDestination) : BookPerson
    data class Narrator(val person: PersonDestination) : BookPerson
}

/**
 * Opens the page of somebody the hero names, where the page itself hands no way to: every page of a
 * book the reader does not hold, whose screen sets it with `OpensBookPeople`. Null draws the names
 * alone.
 */
val LocalOpenBookPerson = staticCompositionLocalOf<((BookPerson) -> Unit)?> { null }

/**
 * A line naming people over a book's colours, and the way to their page: a chevron after it, one
 * person opens at once, several offer the choice, each by name. Without [onOpen], or for a book that
 * came without their keys, the line alone.
 */
@Composable
internal fun BookPeopleLine(
    text: String,
    people: List<PersonDestination>,
    symbol: String,
    style: TextStyle,
    inkAlpha: Float,
    maxLines: Int,
    tag: String,
    /** What a tap does, said to TalkBack. */
    hint: String,
    modifier: Modifier = Modifier,
    onOpen: ((PersonDestination) -> Unit)?,
) {
    val first = people.firstOrNull()
    val line = @Composable { lineModifier: Modifier ->
        Text(text, lineModifier, style = style, color = heroInk(inkAlpha), maxLines = maxLines, overflow = TextOverflow.Ellipsis)
    }
    if (onOpen == null || first == null) {
        line(modifier)
        return
    }
    var menu by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(
            Modifier.testTag(tag).plainClickable(onClickLabel = hint.takeIf { people.size == 1 }) { if (people.size == 1) onOpen(first) else menu = true },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            line(Modifier.weight(1f, fill = false))
            Icon(Symbol("chevron.right"), null, Modifier.size(12.dp), tint = heroInk(inkAlpha - 0.25f))
        }
        DropdownMenu(menu, { menu = false }) {
            people.forEach { person ->
                DropdownMenuItem(
                    text = { Text(person.name) },
                    leadingIcon = { Icon(Symbol(symbol), null) },
                    onClick = {
                        menu = false
                        onOpen(person)
                    },
                )
            }
        }
    }
}

/** The previews' book by these people, each with a page to open. */
internal fun previewBookWithPeople(authors: List<String> = listOf("Isaac Asimov"), narrators: List<String> = emptyList()) = Book(
    id = "people",
    title = "Fondation",
    authors = authors,
    authorKeys = authors.map { it.lowercase() },
    narrators = narrators,
    narratorKeys = narrators.map { it.lowercase() },
    status = ReadingStatus.TO_READ,
)

@Preview(showBackground = true)
@Composable
private fun BookPeopleLinePreview() = PreviewSurface {
    BookPeopleLine(
        "Isaac Asimov",
        listOf(PersonDestination("isaac-asimov", "Isaac Asimov")),
        "author",
        Shiori.type.subheadline,
        0.85f,
        maxLines = 2,
        tag = "book-author-link",
        hint = L("Ouvre la fiche de l'auteur"),
    ) {}
}

package com.polyforms.shiori.features.book

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import com.polyforms.shiori.features.authors.AuthorScreen
import com.polyforms.shiori.features.narrators.NarratorScreen
import com.polyforms.shiori.shared.book.BookPerson
import com.polyforms.shiori.shared.book.LocalOpenBookPerson
import com.polyforms.shiori.shared.platform.currentNavigator

/**
 * Leads the hero's author and "Lu par" lines to their pages, pushed over the page, as on the page of
 * a book held. Around the page of any book the reader does not hold.
 */
@Composable
fun OpensBookPeople(content: @Composable () -> Unit) {
    val navigator = currentNavigator
    val open = remember(navigator) {
        { person: BookPerson ->
            navigator.push {
                when (person) {
                    // The reader may hold nothing of theirs: the name goes along, and the page then
                    // lists it all to add.
                    is BookPerson.Author -> AuthorScreen(person.person.key, person.person.name, isOffered = true)
                    is BookPerson.Narrator -> NarratorScreen(person.person.key, person.person.name)
                }
            }
        }
    }
    CompositionLocalProvider(LocalOpenBookPerson provides open, content = content)
}

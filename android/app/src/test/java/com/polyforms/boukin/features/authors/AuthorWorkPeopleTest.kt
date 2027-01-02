package com.polyforms.boukin.features.authors

import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.features.discover.DiscoverClient
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.discover.ReleaseItem
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.book.PersonDestination
import com.polyforms.boukin.shared.book.authorDestinations
import com.polyforms.boukin.shared.book.narratorDestinations
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test

/** Who a work's page names before the server describes it. */
class AuthorWorkPeopleTest {
    private fun page(work: AuthorWork, item: ReleaseItem, author: String) = AuthorWorkViewModel(work, item, author, DiscoverClient.live).shown

    @Test
    fun `a work off an author's rail opens its author`() {
        val shown = page(AuthorWork("Les Robots", 1950, null), ReleaseItem.AuthorWork("isaac-asimov", "Les Robots"), "Isaac Asimov")
        assertEquals(listOf(PersonDestination("isaac-asimov", "Isaac Asimov")), shown.authorDestinations)
    }

    @Test
    fun `a recording off a narrator's rail opens its narrator, its author named alone`() {
        val work = AuthorWork("Fondation", null, null, author = "Isaac Asimov", format = ReleaseFormat.AUDIOBOOK, narrator = "Frédéric Kneip")
        val shown = page(work, ReleaseItem.NarratorWork("kneip", "Fondation"), "")
        assertEquals(listOf("Isaac Asimov"), shown.authors)
        assertEquals(emptyList<PersonDestination>(), shown.authorDestinations)
        assertEquals(listOf(PersonDestination("kneip", "Frédéric Kneip")), shown.narratorDestinations)
    }

    @Test
    fun `a popular book opens with the people its list names`() {
        val listed = DebugFixtures.discoveries.suggestions[0]
        val pick = listed.copy(
            chartKey = "good-omens",
            release = listed.release.copy(
                authors = listOf("Terry Pratchett", "Neil Gaiman"),
                authorKeys = listOf("terry-pratchett", "neil-gaiman"),
                narrators = listOf("Kelly Marot"),
                narratorKeys = listOf("kelly-marot"),
            ),
        )
        val shown = page(pick.work, ReleaseItem.AcclaimedBook("good-omens", pick.format), "Terry Pratchett")
        assertEquals(listOf("terry-pratchett", "neil-gaiman"), shown.authorDestinations.map { it.key })
        assertEquals(listOf("kelly-marot"), shown.narratorDestinations.map { it.key })
    }

    private fun kept(work: AuthorWork, author: String): List<String> = runBlocking {
        val drafts = mutableListOf<BookDraft>()
        val client = object : DiscoverClient by DiscoverClient.live {
            override suspend fun addSuggestion(draft: BookDraft): String {
                drafts += draft
                return "book-1"
            }
        }
        AuthorWorkViewModel(work, ReleaseItem.AuthorWork("key", work.title), author, client).add(UnownedBookAddition.PILE, BookFormat.BOOK)
        drafts.single().authors
    }

    @Test
    fun `a book kept from its page keeps every author`() {
        val people = WorkPeople(authors = listOf("Terry Pratchett", "Neil Gaiman"))
        assertEquals(listOf("Terry Pratchett", "Neil Gaiman"), kept(AuthorWork("De bons présages", 1990, null, people = people), "Terry Pratchett"))
        assertEquals(listOf("Terry Pratchett"), kept(AuthorWork("De bons présages", 1990, null, people = WorkPeople()), "Terry Pratchett"))
        assertEquals(emptyList<String>(), kept(AuthorWork("De bons présages", 1990, null, people = WorkPeople()), ""))
    }
}

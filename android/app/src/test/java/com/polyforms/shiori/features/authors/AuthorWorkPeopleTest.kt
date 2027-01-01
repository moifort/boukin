package com.polyforms.shiori.features.authors

import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.features.discover.DiscoverClient
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.ReleaseItem
import com.polyforms.shiori.shared.book.PersonDestination
import com.polyforms.shiori.shared.book.authorDestinations
import com.polyforms.shiori.shared.book.narratorDestinations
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
}

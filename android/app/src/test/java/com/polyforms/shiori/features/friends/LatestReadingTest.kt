package com.polyforms.shiori.features.friends

import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Duration
import java.time.Instant

/** Every friend shown, the Amis tab leads with each one's latest reading. */
class LatestReadingTest {
    private val now = Instant.parse("2026-12-14T12:00:00Z")

    private fun daysAgo(days: Long) = now.minus(Duration.ofDays(days))

    private fun entry(friend: String, id: String, active: Instant? = null, started: Instant? = null, shelved: Instant? = null) = FriendsShelfEntry(
        friend,
        friend,
        FriendBook(
            Book(id = id, title = id, authors = listOf("Auteur"), status = ReadingStatus.READING, startedAt = started, shelvedAt = shelved),
            inLibrary = false,
            lastActivityAt = active,
        ),
    )

    private fun latest(vararg entries: FriendsShelfEntry) = FriendsShelf(reading = entries.toList()).latestReadingPerFriend(now = now).map { it.id }

    @Test
    fun `one book a friend, the most recently active first`() {
        val rail = latest(
            entry("lea", "old", active = daysAgo(9)),
            entry("marc", "m", active = daysAgo(3)),
            entry("lea", "new", active = daysAgo(1)),
        )
        assertEquals(listOf("lea-new", "marc-m"), rail)
    }

    @Test
    fun `a friend idle for over thirty days leaves the rail`() {
        assertEquals(listOf("lea-edge"), latest(entry("lea", "edge", active = daysAgo(30)), entry("marc", "m", active = daysAgo(31))))
    }

    @Test
    fun `a book without activity counts from its start, else its shelf day`() {
        val rail = latest(
            entry("lea", "started", started = daysAgo(4), shelved = daysAgo(90)),
            entry("marc", "shelved", shelved = daysAgo(2)),
            entry("sophie", "undated"),
        )
        assertEquals(listOf("marc-shelved", "lea-started"), rail)
    }

    @Test
    fun `nobody reading draws no rail`() {
        assertEquals(emptyList<String>(), latest())
    }
}

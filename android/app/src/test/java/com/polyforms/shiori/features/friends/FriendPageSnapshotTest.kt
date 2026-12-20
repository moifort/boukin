package com.polyforms.shiori.features.friends

import com.polyforms.shiori.features.home.Dashboard
import com.polyforms.shiori.features.home.ReadingYear
import java.time.Instant
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FriendPageSnapshotTest {
    private val friend = Friend("one", "Alex", Instant.EPOCH)

    @Test
    fun `a saved page restores years and people without a pending invitation or a tab read`() {
        val dashboard = Dashboard(
            currentYear = 2026, booksPerYear = emptyList(), pagesPerMonth = emptyList(),
            hoursPerMonth = emptyList(), reading = emptyList(), lastFinished = null, toReadCount = 0,
            genres = emptyList(), series = emptyList(), libraryIsEmpty = false,
        )
        val person = FriendOfFriend("two", "two", mutual = false)
        val stats = FriendStatistics(dashboard, listOf(ReadingYear(2026, 1, emptyList())))
        val page = FriendPageSnapshot(friend, stats, listOf(person.copy(sending = true)))
        val serializer = FriendPageSnapshot.serializer()
        val restored = Json.decodeFromString(serializer, Json.encodeToString(serializer, page))
        assertEquals(FriendPageSnapshot(friend, stats, listOf(person)), FriendPageSnapshot.initial("one", restored) { error("unexpected tab read") })
    }

    @Test
    fun `the fallback only uses a matching friend and never another page`() {
        val other = friend.copy(userId = "two")
        assertEquals(FriendPageSnapshot(friend), FriendPageSnapshot.initial("one", null) { listOf(other, friend) })
        assertNull(FriendPageSnapshot.initial("one", FriendPageSnapshot(other)) { listOf(other) })
    }
}

package com.polyforms.boukin.features.friends

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test

class FriendShelfListModelTest {
    @Test fun returningPreservesPagesUntilTheQueryChanges() = runBlocking {
        val model = FriendShelfListModel<String>({ it }, { it })
        model.loadOnAppear("all") { listOf("first") to true }
        model.loadMore { listOf("second") to false }
        model.loadOnAppear("all") { emptyList<String>() to false }
        assertEquals(listOf("first", "second"), model.rows)
        model.loadOnAppear("loved") { listOf("second") to false }
        assertEquals(listOf("second"), model.rows)
    }

    private data class Row(val id: String, val cover: String = "old", val owned: Boolean = false)

    private val rows = listOf("a", "b", "c", "d", "e").map { Row(it) }
    private val paged: suspend (String?) -> Pair<List<Row>, Boolean> = { after -> if (after == null) rows.take(3) to true else rows.drop(3) to false }
    private fun model() = FriendShelfListModel<Row>({ it.id }, { it.copy(owned = true) })

    @Test fun aReloadKeepsThePagesLoaded() = runBlocking {
        val asked = mutableListOf<String?>()
        val model = model()
        model.load("all", paged)
        model.loadMore(paged)

        val redrawn = rows.map { it.copy(cover = "picked") }
        model.reload("all") { after ->
            asked += after
            if (after == null) redrawn.take(3) to true else redrawn.drop(3) to false
        }

        assertEquals(listOf(null, "c"), asked)
        assertEquals(redrawn, model.rows)
        assertEquals(false, model.hasMore)
    }

    @Test fun aReloadStopsOnAPageThatBringsNothingNew() = runBlocking {
        var asked = 0
        val model = model()
        model.load("all", paged)
        model.loadMore(paged)

        model.reload("all") {
            asked += 1
            rows.take(3) to true
        }

        assertEquals(2, asked)
        assertEquals(rows.take(3), model.rows)
    }

    @Test fun aBookTakenDuringAReloadStaysTaken() = runBlocking {
        var asked = 0
        val model = model()
        model.load("all", paged)

        model.reload("all") {
            asked += 1
            // Taken while the first answer was on its way: the server says so from the second one on.
            if (asked == 1) {
                model.markOwned("a")
                rows.take(3) to true
            } else {
                listOf(rows[0].copy(owned = true), rows[1], rows[2]) to true
            }
        }

        assertEquals(2, asked)
        assertEquals(true, model.rows.first().owned)
    }
}

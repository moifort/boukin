package com.polyforms.shiori.features.friends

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
}

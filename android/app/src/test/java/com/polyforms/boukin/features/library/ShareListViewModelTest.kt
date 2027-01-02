package com.polyforms.boukin.features.library

import com.polyforms.boukin.features.wishlist.Wishlist
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.ReadingStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** The message of one list: what it asks, how far it reads, and what it says when it cannot. */
class ShareListViewModelTest {
    private val now = Instant.ofEpochSecond(1_798_000_000)

    private class Client(val wish: suspend () -> Wishlist = { Wishlist() }, val page: suspend (String?) -> LibraryPageResult) : ShareListClient {
        val reads = mutableListOf<String>()
        val shelves = mutableListOf<ShelfQuery>()
        override suspend fun shelf(query: ShelfQuery, limit: Int, after: String?): LibraryPageResult {
            shelves += query
            return page(after)
        }
        override suspend fun lovedSeries(view: ShelvesView): List<FollowedSeries> {
            reads += "sagas"
            return emptyList()
        }
        override suspend fun wishlist(): Wishlist {
            reads += "wishlist"
            return wish()
        }
    }

    private fun read(id: String, daysAgo: Long) = Book(id = id, title = id, authors = listOf("Frank Herbert"), status = ReadingStatus.READ, shelvedAt = now.minusSeconds(daysAgo * 86_400))
    private fun single(vararg books: Book) = Client { LibraryPageResult(books.toList(), false) }
    private fun paged(pages: Map<String?, List<Book>>) = Client { after -> LibraryPageResult(pages[after] ?: error("one page too many"), true) }

    @Test
    fun `the hearted books and sagas are asked less those not to share`() = runBlocking {
        val client = single(read("Dune", 10))
        val model = ShareListViewModel(ShareList.LOVED, client)
        model.load()
        model.load()
        assertEquals(listOf(ShelfQuery(favorite = true, shareable = true)), client.shelves)
        assertEquals(listOf("sagas"), client.reads)
        assertTrue(model.message!!.text.contains("Dune"))
    }

    @Test
    fun `the year asks every page down to the first book older than it`() = runBlocking {
        val client = paged(mapOf(null to listOf(read("Un", 1)), "Un" to listOf(read("Deux", 200), read("Vieux", 400))))
        val model = ShareListViewModel(ShareList.READ_LAST_YEAR, client) { now }
        model.load()
        assertEquals(ShelfQuery(status = ReadingStatus.READ, shareable = true), client.shelves.first())
        assertEquals(2, model.message?.bookCount)
        assertFalse(model.failed)
        assertTrue(client.reads.isEmpty())
    }

    @Test
    fun `the hearted books are read however old`() = runBlocking {
        val model = ShareListViewModel(ShareList.LOVED, paged(mapOf(null to listOf(read("Un", 1)), "Un" to listOf(read("Vieux", 4_000)), "Vieux" to emptyList())))
        model.load()
        assertEquals(2, model.message?.bookCount)
    }

    @Test
    fun `a list with nothing to send is not a failure`() = runBlocking {
        val client = single()
        val model = ShareListViewModel(ShareList.WISHLIST, client)
        model.load()
        assertTrue(model.message!!.isEmpty)
        assertFalse(model.failed)
        assertEquals(listOf("wishlist"), client.reads)
        assertTrue(client.shelves.isEmpty())
    }

    @Test
    fun `a list that cannot be read says so and may be asked again`() = runBlocking {
        var isUp = false
        val model = ShareListViewModel(ShareList.LOVED, Client { if (isUp) LibraryPageResult(listOf(read("Dune", 1)), false) else error("down") })
        model.load()
        assertTrue(model.failed)
        assertNull(model.message)
        isUp = true
        model.load()
        assertFalse(model.failed)
        assertEquals(1, model.message?.bookCount)
    }

    @Test
    fun `a sheet closed while reading is not a failure`() = runBlocking {
        val model = ShareListViewModel(ShareList.WISHLIST, Client(wish = { throw CancellationException() }) { LibraryPageResult(emptyList(), false) })
        model.load()
        assertFalse(model.failed)
    }
}

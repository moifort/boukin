package com.polyforms.shiori.features.library

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.features.wishlist.WishlistClient
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.FollowedSeries
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Where the list a reader shares is read from: the library's pages and the wish list, the same
 * queries their own pages ask, but for the books marked "do not share", left out.
 */
interface ShareListClient {
    suspend fun shelf(query: ShelfQuery, limit: Int, after: String?): LibraryPageResult
    suspend fun lovedSeries(view: ShelvesView): List<FollowedSeries>
    suspend fun wishlist(): Wishlist

    companion object {
        fun of(library: LibraryClient, wishlist: WishlistClient): ShareListClient = object : ShareListClient {
            override suspend fun shelf(query: ShelfQuery, limit: Int, after: String?) = library.shelf(query, limit, after)
            override suspend fun lovedSeries(view: ShelvesView) = library.lovedSeries(view)
            override suspend fun wishlist() = wishlist.wishlist()
        }

        val live: ShareListClient = of(LibraryClient.live, WishlistClient.live)
    }
}

/**
 * The message of one list, read once when its sheet opens. What it costs the server: "Idées cadeaux"
 * the wish list, as its page; "Coups de cœur" one scan of the library and the saga opinions, as its
 * page; "Lus ces 12 derniers mois" the books read, newest first, a page of 200 at a time, stopped at
 * the first one older than a year.
 */
class ShareListViewModel(val list: ShareList, private val client: ShareListClient, private val now: () -> Instant = { Instant.now() }) {
    /** Null until it is read. */
    var message by mutableStateOf<ShareMessage?>(null)
        private set

    /** The list could not be read. Kept while it is asked again, so the button that asks stays there to show it. */
    var failed by mutableStateOf(false)
        private set

    /** What the sheet opens on, and what "Réessayer" asks again. */
    suspend fun load() {
        if (message != null) return
        try {
            message = written()
            failed = false
        } catch (error: Exception) {
            if (isCancellation(error)) return
            reportError(error)
            failed = true
        }
    }

    private suspend fun written(): ShareMessage = when (list) {
        ShareList.LOVED -> coroutineScope {
            val sagas = async { client.lovedSeries(ShelvesView()) }
            val books = pages(ShelfQuery(favorite = true, shareable = true))
            ShareMessage.loved(books, sagas.await())
        }
        ShareList.READ_LAST_YEAR -> {
            val since = ZonedDateTime.ofInstant(now(), ZoneId.systemDefault()).minusYears(1).toInstant()
            ShareMessage.readLastYear(pages(ShelfQuery(status = ReadingStatus.READ, shareable = true), until = since), since)
        }
        ShareList.WISHLIST -> ShareMessage.wishlist(client.wishlist())
    }

    /** Every page of a shelf, newest first, or only down to [until]. */
    private suspend fun pages(query: ShelfQuery, until: Instant? = null): List<Book> {
        val all = mutableListOf<Book>()
        var more = true
        while (more) {
            val page = client.shelf(query, 200, all.lastOrNull()?.id)
            all += page.books
            more = page.hasMore && page.books.isNotEmpty()
            val last = page.books.lastOrNull()?.shelvedAt
            if (until != null && last != null && last < until) more = false
        }
        return all
    }
}

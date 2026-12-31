package com.polyforms.shiori.features.wishlist

import com.polyforms.shiori.features.discover.components.pages.UnownedBookStore
import com.polyforms.shiori.features.discover.components.pages.store
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoverClient
import com.polyforms.shiori.features.discover.Release
import com.polyforms.shiori.features.discover.ReleaseDescriber
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.ReleaseItem
import com.polyforms.shiori.features.discover.ReleaseSaga
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookRecommendation
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError

/**
 * A book wished for, on its own page: its description, asked for when it opens, and what the reader
 * makes of it — on the pile, read already, or off the list.
 */
class WishViewModel(wish: Wish, private val client: WishlistClient, discover: DiscoverClient) {
    /** Its recommendation is replaced once the reader says who gave it. */
    var wish by mutableStateOf(wish)
        private set
    private val describer = ReleaseDescriber(wish.release) { discover.describe(ReleaseItem.Wish(wish.id)) }

    /** The wish as the list drew it, then as the server described it. */
    val shown: Book get() = describer.release.book("wish-${wish.id}")
    val store: UnownedBookStore? get() = describer.release.store
    val isDescribing: Boolean get() = describer.isDescribing
    val releaseKey: String get() = describer.release.key

    fun drawCover(url: String) = describer.drawCover(url)

    /** Why an action failed, for the alert; null once read. */
    var actionError by mutableStateOf<String?>(null)

    suspend fun describe() = describer.describe()

    /** Its saga's row, read once the server names the saga. */
    val saga = ReleaseSaga(discover::sagaVolumes, discover::cataloguedSagaVolumes)

    /** The saga the server names on it, which its description may only bring: the row is read again when it changes. */
    val namedSeriesId: String? get() = describer.release.series?.id

    suspend fun loadSaga() = saga.load(shown)

    /** Onto the shelf: the wish then goes on its own. Says whether it went. */
    suspend fun add(status: ReadingStatus, hidden: Boolean = false): Boolean = act { client.addBook(wish.draft(status).copy(hidden = hidden)) }

    /** Off the list. Says whether it went. */
    suspend fun remove(): Boolean = act { client.remove(wish.id) }

    /**
     * Records who recommended it; null forgets them. Answers null once saved, or what the sheet,
     * which stays open, says of the failure. The rest of the page stays as drawn.
     */
    suspend fun setRecommendation(recommendation: BookRecommendation?): String? = try {
        val updated = client.setRecommendation(wish.id, recommendation)
        wish = wish.copy(recommendation = updated.recommendation, originLabel = updated.originLabel)
        null
    } catch (error: Throwable) {
        if (isCancellation(error)) throw error
        reportError(error)
    }

    private suspend fun act(work: suspend () -> Unit): Boolean = try {
        // The pile and the list read it again on the notice the call posts.
        work()
        true
    } catch (error: Throwable) {
        if (isCancellation(error)) throw error
        actionError = reportError(error)
        false
    }
}

/** The release its page starts from: what the list knew of it, out, to be described. */
val Wish.release: Release
    get() = Release.listed(
        key = "wish-$id",
        title = title,
        authors = authors,
        releaseFormat = if (format == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK,
        state = AwaitedState.AVAILABLE,
        format = format,
        language = language,
        watched = false,
        isbn13 = isbn13,
        coverURL = coverURL,
    )

/**
 * Where it came from, under its author, as its cover is labelled. Null when someone recommended it:
 * their bubble under "Commentaires" says so.
 */
val Wish.originLine: String? get() = if (recommendedBy == null) originCaption else null

package com.polyforms.shiori.shared

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async

/**
 * What names a book for a public rating looked up, whatever the view or the suggestion showing it:
 * the home's hero and the book's page share one answer.
 */
data class NamedCommunityRatingKey(val title: String, val author: String?, val language: BookLanguage, val format: BookFormat) {
    companion object {
        fun of(book: Book) = NamedCommunityRatingKey(book.title.trim(), book.authors.firstOrNull(), book.language ?: BookLanguage.FR, book.format)
    }
}

/** What names a book of the reader's library for its rating: another title, author or language is another question. */
data class CommunityRatingAsk(val id: String, val title: String, val author: String?, val language: BookLanguage?, val format: BookFormat) {
    companion object {
        fun of(book: Book) = CommunityRatingAsk(book.id, book.title, book.authors.firstOrNull(), book.language, book.format)
    }
}

/**
 * The readers' ratings looked up since the app opened, and the lookups on their way: a book is asked
 * once however many cards show it. A rating and its confirmed absence are both kept; a lookup that
 * failed is not, and is asked again.
 *
 * A caller that leaves only stops waiting: the lookup goes on, and its answer is kept.
 */
class CommunityRatingCache<Key : Any>(
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
) {
    private val asked = mutableMapOf<Key, Deferred<CommunityRating?>>()

    suspend fun rating(key: Key, load: suspend () -> CommunityRating?): CommunityRating? = synchronized(asked) {
        asked.getOrPut(key) {
            scope.async(start = CoroutineStart.LAZY) {
                try {
                    load()
                } catch (failure: Throwable) {
                    synchronized(asked) { asked.remove(key) }
                    throw failure
                }
            }
        }
    }.await()
}

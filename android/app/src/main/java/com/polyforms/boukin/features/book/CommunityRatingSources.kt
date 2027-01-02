package com.polyforms.boukin.features.book

import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.graphql.BookPublicRatingQuery
import com.polyforms.boukin.graphql.PublicRatingQuery
import com.polyforms.boukin.shared.*

object CommunityRatingSources {
    private val namedCache = CommunityRatingCache<NamedCommunityRatingKey>()
    private val ownedCache = CommunityRatingCache<CommunityRatingAsk>()

    /** A book of the reader's library: the rating found is written on it. */
    val owned: suspend (Book) -> CommunityRating? = { book ->
        lookup(book, ownedCache, CommunityRatingAsk.of(book)) {
            GraphQLClient.fetch(BookPublicRatingQuery(book.id)).bookPublicRating?.let { CommunityRating(it.stars, it.count, it.source?.asDomain) }
        }
    }

    /** Any book, named by its title, first author and language: a wish, a suggestion, a friend's book, a scan being checked. */
    val named: suspend (Book) -> CommunityRating? = { book ->
        lookup(book, namedCache, NamedCommunityRatingKey.of(book)) {
            GraphQLClient.fetch(PublicRatingQuery(
                title = book.title, author = Optional.presentIfNotNull(book.authors.firstOrNull()),
                format = Optional.present(book.format.graphQL),
                language = (book.language ?: BookLanguage.FR).graphQL,
            )).publicRating?.let { CommunityRating(it.stars, it.count, it.source?.asDomain) }
        }
    }

    private suspend fun <Key : Any> lookup(
        book: Book,
        cache: CommunityRatingCache<Key>,
        key: Key,
        fetch: suspend () -> CommunityRating?,
    ): CommunityRating? {
        if (book.title.isBlank()) return null
        if (Showcase.isOn) return CommunityRating(4.6, 3412, if (book.format == BookFormat.AUDIOBOOK) CommunityRating.Source.AUDIBLE else CommunityRating.Source.GOODREADS)
        return try {
            cache.rating(key) {
                try {
                    fetch()
                } catch (failure: Exception) {
                    // Once, however many cards wait for it.
                    reportError(failure)
                    throw failure
                }
            }
        } catch (failure: Exception) {
            if (isCancellation(failure)) throw failure
            null
        }
    }
}

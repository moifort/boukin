package com.polyforms.shiori.features.book

import com.apollographql.apollo.api.Optional
import com.polyforms.shiori.graphql.BookPublicRatingQuery
import com.polyforms.shiori.graphql.PublicRatingQuery
import com.polyforms.shiori.shared.*

object CommunityRatingSources {
    val owned: suspend (Book) -> CommunityRating? = { book ->
        lookup(book) {
            GraphQLClient.fetch(BookPublicRatingQuery(book.id)).bookPublicRating?.let { CommunityRating(it.stars, it.count, it.source?.asDomain) }
        }
    }

    val named: suspend (Book) -> CommunityRating? = { book ->
        lookup(book) {
            GraphQLClient.fetch(PublicRatingQuery(
                title = book.title, author = Optional.presentIfNotNull(book.authors.firstOrNull()),
                format = Optional.present(book.format.graphQL),
                language = (book.language ?: BookLanguage.FR).graphQL,
            )).publicRating?.let { CommunityRating(it.stars, it.count, it.source?.asDomain) }
        }
    }

    private suspend fun lookup(book: Book, fetch: suspend () -> CommunityRating?): CommunityRating? {
        if (book.title.isBlank()) return null
        if (Showcase.isOn) return CommunityRating(4.6, 3412, if (book.format == BookFormat.AUDIOBOOK) CommunityRating.Source.AUDIBLE else CommunityRating.Source.GOODREADS)
        return try { fetch() } catch (failure: Exception) {
            if (isCancellation(failure)) throw failure
            reportError(failure)
            null
        }
    }
}

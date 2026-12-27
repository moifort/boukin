package com.polyforms.shiori.features.genre

import com.polyforms.shiori.features.discover.asDomain
import com.polyforms.shiori.features.discover.asPopular
import com.polyforms.shiori.features.discover.latestFirst
import com.polyforms.shiori.graphql.GenreOffersQuery
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.GraphQLClient
import com.polyforms.shiori.shared.Showcase
import com.polyforms.shiori.shared.graphQL

object GenreApi {
    /** The genre's winners and its popular books, in one request. */
    suspend fun offers(genre: BookGenre): GenreOffers {
        if (Showcase.isOn) return GenreFixtures.content.offers ?: GenreOffers()
        val data = GraphQLClient.fetch(GenreOffersQuery(genre.graphQL))
        return GenreOffers(
            winners = data.awardSections.flatMap { section -> section.awardSectionFields.winners.map { it.awardWinnerFields.asDomain }.latestFirst },
            popular = data.acclaimedBooks.map { it.acclaimedBookFields.asPopular },
        )
    }
}

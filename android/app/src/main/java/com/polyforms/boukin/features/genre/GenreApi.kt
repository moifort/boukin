package com.polyforms.boukin.features.genre

import com.polyforms.boukin.features.discover.asDomain
import com.polyforms.boukin.features.discover.asPopular
import com.polyforms.boukin.features.discover.latestFirst
import com.polyforms.boukin.graphql.GenreOffersQuery
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.graphQL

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

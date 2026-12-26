package com.polyforms.shiori.features.influencers

import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.authors.PortraitChoice

/** What the influencer screens ask of the server. */
interface InfluencersClient {
    /** The page of whoever a recommendation names, answered at once; null when the reader holds nothing of theirs. */
    suspend fun page(name: String): InfluencerPage?

    /** The same page once the web was asked about them: the AI's slow call. */
    suspend fun catalogue(name: String): InfluencerPage?

    /** The Library's list of influencers, every account at once: A to Z when asked by name, the one met last first otherwise. */
    suspend fun list(order: AuthorListOrder): List<FollowedInfluencer>

    /** Hearts the account or takes the heart back; answers what is now true. */
    suspend fun setFavorite(name: String, favorite: Boolean): Boolean

    /** Writes a correction for every reader; answers the page as it now reads. */
    suspend fun correct(name: String, correction: InfluencerCorrection): InfluencerPage?
    suspend fun portraitChoices(name: String): List<PortraitChoice>

    /** The account's picture alone, free: null until its page found one. */
    suspend fun portrait(name: String): String? = null

    companion object {
        val live: InfluencersClient = object : InfluencersClient {
            override suspend fun page(name: String) = InfluencersApi.page(name, waitForCatalogue = false)
            override suspend fun catalogue(name: String) = InfluencersApi.page(name, waitForCatalogue = true)
            override suspend fun list(order: AuthorListOrder) = InfluencersApi.list(order)
            override suspend fun setFavorite(name: String, favorite: Boolean) = InfluencersApi.setFavorite(name, favorite)
            override suspend fun correct(name: String, correction: InfluencerCorrection) = InfluencersApi.correct(name, correction)
            override suspend fun portraitChoices(name: String) = InfluencersApi.portraitChoices(name)
            override suspend fun portrait(name: String) = InfluencersApi.portrait(name)
        }
    }
}

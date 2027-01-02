package com.polyforms.boukin.features.influencers

import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.features.authors.AuthorListOrder
import com.polyforms.boukin.features.authors.PortraitChoice
import com.polyforms.boukin.features.authors.optional
import com.polyforms.boukin.features.discover.asDomain
import com.polyforms.boukin.features.wishlist.Wishlist
import com.polyforms.boukin.features.wishlist.asDomain
import com.polyforms.boukin.graphql.CorrectInfluencerMutation
import com.polyforms.boukin.graphql.InfluencerListQuery
import com.polyforms.boukin.graphql.InfluencerPageQuery
import com.polyforms.boukin.graphql.InfluencerPortraitChoicesQuery
import com.polyforms.boukin.graphql.InfluencerPortraitQuery
import com.polyforms.boukin.graphql.SetInfluencerFavoriteMutation
import com.polyforms.boukin.graphql.fragment.InfluencerPageFields
import com.polyforms.boukin.graphql.type.InfluencerAccountInput
import com.polyforms.boukin.graphql.type.InfluencerOrder
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.asBook
import com.polyforms.boukin.graphql.type.SocialPlatform as GraphQLPlatform

object InfluencersApi {
    /**
     * The page of whoever a recommendation names. Null when the reader holds nothing they recommended
     * and never scanned one of their posts. `waitForCatalogue` false answers at once, saying when a
     * web lookup is what comes next.
     */
    suspend fun page(name: String, waitForCatalogue: Boolean): InfluencerPage? {
        if (Showcase.isOn) return InfluencerFixtures.page
        return GraphQLClient.fetch(InfluencerPageQuery(name, Optional.present(waitForCatalogue))).influencer?.influencerPageFields?.asDomain
    }

    /** The picture of whoever a recommendation names, as their page keeps it. Asks the web nothing. */
    suspend fun portrait(name: String): String? {
        if (Showcase.isOn) return InfluencerFixtures.page.avatarURL
        return GraphQLClient.fetch(InfluencerPortraitQuery(name)).influencer?.avatarUrl
    }

    /** Hearts the account, or takes the heart back. Answers what is now true. */
    suspend fun setFavorite(name: String, favorite: Boolean): Boolean {
        if (Showcase.isOn) return favorite
        return GraphQLClient.perform(SetInfluencerFavoriteMutation(name, favorite)).setInfluencerFavorite
    }

    /** Writes the reader's correction, for every reader. Answers the page as it now reads. */
    suspend fun correct(name: String, correction: InfluencerCorrection): InfluencerPage =
        GraphQLClient.perform(
            CorrectInfluencerMutation(
                name = name,
                biography = correction.biography.optional(),
                accounts = Optional.presentIfNotNull(correction.accounts?.map { InfluencerAccountInput(handle = it.handle, platform = it.platform.graphQL) }),
                avatarUrl = Optional.presentIfNotNull(correction.avatarURL),
            ),
        ).correctInfluencer.influencerPageFields.asDomain

    /** The pictures the reader may give the account: the one drawn now first, then each network's profile photo. */
    suspend fun portraitChoices(name: String): List<PortraitChoice> {
        if (Showcase.isOn) return emptyList()
        return GraphQLClient.fetch(InfluencerPortraitChoicesQuery(name)).influencerPortraitChoices.orEmpty()
            .map { PortraitChoice(PortraitChoice.Source.WEB, it.url, it.isCurrent, network = it.platform?.asDomain) }
    }

    /** The Library's list of the accounts the reader scanned a post of: A to Z by name, the one met last first otherwise. */
    suspend fun list(order: AuthorListOrder): List<FollowedInfluencer> {
        if (Showcase.isOn) return InfluencerFixtures.influencers(order)
        val asked = if (order == AuthorListOrder.NAME) InfluencerOrder.NAME else InfluencerOrder.RECENT
        return GraphQLClient.fetch(InfluencerListQuery(asked)).influencers.map { row ->
            FollowedInfluencer(
                handle = row.handle,
                platforms = row.platforms.mapNotNull { it.asDomain },
                avatarURL = row.avatarUrl,
                recommendedCount = row.recommendedCount,
                books = row.books.map { it.bookSummary.asBook },
                wishlist = Wishlist(row.wishes.map { it.wishFields.asDomain }, row.awaited.map { it.awaitedEditionFields.asDomain }),
                favorite = row.favorite,
            )
        }
    }
}

private val InfluencerPageFields.asDomain: InfluencerPage
    get() = InfluencerPage(
        handle = handle,
        platforms = platforms.mapNotNull { it.asDomain },
        links = links.mapNotNull { link -> link.platform.asDomain?.let { InfluencerLink(it, link.url) } },
        accounts = accounts.mapNotNull { account -> account.platform.asDomain?.let { InfluencerAccount(it, account.handle) } },
        favorite = favorite,
        isCorrectable = correctable,
        biography = biography,
        avatarURL = avatarUrl,
        isAwaitingCatalogue = awaitingCatalogue,
        recommendedCount = recommendedCount,
        readCount = readCount,
        toReadCount = toReadCount,
        averageRating = averageRating,
        toRead = toRead.map { it.bookSummary.asBook },
        read = read.map { it.bookSummary.asBook },
        dropped = dropped.map { it.bookSummary.asBook },
        wishlist = Wishlist(wishes.map { it.wishFields.asDomain }, awaited.map { it.awaitedEditionFields.asDomain }),
    )

/** Null for a network this build does not know. */
internal val GraphQLPlatform.asDomain: SocialPlatform?
    get() = when (this) {
        GraphQLPlatform.TIKTOK -> SocialPlatform.TIKTOK
        GraphQLPlatform.INSTAGRAM -> SocialPlatform.INSTAGRAM
        GraphQLPlatform.YOUTUBE -> SocialPlatform.YOUTUBE
        GraphQLPlatform.X -> SocialPlatform.X
        GraphQLPlatform.THREADS -> SocialPlatform.THREADS
        GraphQLPlatform.BLUESKY -> SocialPlatform.BLUESKY
        GraphQLPlatform.FACEBOOK -> SocialPlatform.FACEBOOK
        GraphQLPlatform.OTHER -> SocialPlatform.OTHER
        GraphQLPlatform.UNKNOWN__ -> null
    }

/** Where a book was shared from: a network this build does not know reads as "other", the book was still shared. */
internal val GraphQLPlatform.asShared: SocialPlatform get() = asDomain ?: SocialPlatform.OTHER

val SocialPlatform.graphQL: GraphQLPlatform
    get() = when (this) {
        SocialPlatform.TIKTOK -> GraphQLPlatform.TIKTOK
        SocialPlatform.INSTAGRAM -> GraphQLPlatform.INSTAGRAM
        SocialPlatform.YOUTUBE -> GraphQLPlatform.YOUTUBE
        SocialPlatform.X -> GraphQLPlatform.X
        SocialPlatform.THREADS -> GraphQLPlatform.THREADS
        SocialPlatform.BLUESKY -> GraphQLPlatform.BLUESKY
        SocialPlatform.FACEBOOK -> GraphQLPlatform.FACEBOOK
        SocialPlatform.OTHER -> GraphQLPlatform.OTHER
    }

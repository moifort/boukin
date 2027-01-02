package com.polyforms.boukin.features.discover

import com.polyforms.boukin.graphql.AcclaimedBooksQuery
import com.polyforms.boukin.graphql.DismissAcclaimedBookMutation
import com.polyforms.boukin.graphql.ReconsiderAcclaimedBookMutation
import com.polyforms.boukin.graphql.fragment.AcclaimedBookFields
import com.polyforms.boukin.shared.CommunityRating
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.asDomain

/** Chart entries share discovery choices, but use the store key for dismissal and description. */
val AcclaimedBookFields.asPopular: Suggestion
    get() = Suggestion(
        id = "popular-$id", chartKey = key, chartRating = CommunityRating(stars, ratingsCount),
        format = format.asRelease(), reason = "", short = "", references = emptyList(),
        awaitableFormats = emptyList(), awaitedEditionId = null,
        release = release.releaseFields.asRelease.copy(genre = genre.asDomain),
        wishable = wishableFormats.mapNotNull(ReleaseFormat::of),
    )

object AcclaimedApi {
    suspend fun books(): List<Suggestion> = if (Showcase.isOn) emptyList() else
        GraphQLClient.fetch(AcclaimedBooksQuery()).acclaimedBooks.map { it.acclaimedBookFields.asPopular }

    suspend fun dismiss(key: String) {
        if (!Showcase.isOn) GraphQLClient.perform(DismissAcclaimedBookMutation(key), changesLibrary = false)
    }

    suspend fun reconsider(key: String) {
        if (!Showcase.isOn) GraphQLClient.perform(ReconsiderAcclaimedBookMutation(key), changesLibrary = false)
    }
}

package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.features.influencers.graphQL
import com.polyforms.boukin.features.influencers.asShared
import com.polyforms.boukin.features.influencers.SocialPlatform
import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.book.graphQL
import com.polyforms.boukin.features.book.wordsOnTheList
import com.polyforms.boukin.features.discover.asDomain
import com.polyforms.boukin.graphql.RemoveWishMutation
import com.polyforms.boukin.graphql.SetWishRecommendationMutation
import com.polyforms.boukin.graphql.WishBookMutation
import com.polyforms.boukin.graphql.WishFriendBookMutation
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.graphql.WishlistQuery
import com.polyforms.boukin.graphql.fragment.WishFields
import com.polyforms.boukin.graphql.type.SeriesPlacementInput
import com.polyforms.boukin.graphql.type.WishOrigin
import com.polyforms.boukin.graphql.type.WishedBookInput
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.asDomain
import com.polyforms.boukin.shared.asOptional
import com.polyforms.boukin.shared.graphQL
import com.polyforms.boukin.shared.parseISO8601
import com.polyforms.boukin.shared.present
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import java.time.Instant

object WishlistApi {
    private val changes = MutableSharedFlow<Unit>(extraBufferCapacity = 4)
    val didChange: SharedFlow<Unit> get() = changes

    suspend fun wishlist(): Wishlist {
        if (Showcase.isOn) return Wishlist()
        val data = GraphQLClient.fetch(WishlistQuery()).wishlist
        return Wishlist(data.wishes.map { it.wishFields.asDomain }, data.awaited.map { it.awaitedEditionFields.asDomain })
    }

    suspend fun wish(draft: BookDraft, origin: Wish.Origin, label: String? = null, sharedOn: SocialPlatform? = null): Wish {
        val book = WishedBookInput(
            authors = draft.authors.ifEmpty { null }.present(),
            coverUrl = draft.coverURL.asOptional(),
            format = draft.format.graphQL,
            genre = draft.genre?.graphQL.present(),
            isbn13 = draft.isbn13.asOptional(),
            language = draft.language?.graphQL.present(),
            series = draft.series?.let { SeriesPlacementInput(name = it.name, volume = it.volume.present()) }.present(),
            title = draft.title,
        )
        val data = GraphQLClient.perform(
            WishBookMutation(
                book = book,
                origin = WishOrigin.safeValueOf(origin.name),
                originLabel = Optional.presentIfNotNull(label),
                sharedOn = Optional.presentIfNotNull(sharedOn?.graphQL),
                recommendation = draft.recommendation.wordsOnTheList,
            ),
            changesLibrary = false,
        )
        changes.tryEmit(Unit)
        return data.wishBook.wishFields.asDomain
    }

    /** Wishes for a book seen on a friend's shelf, in the format of the menu's section; null keeps the friend's. The server re-reads it. */
    suspend fun wish(friendId: String, bookId: String, format: ReleaseFormat? = null): Wish {
        val data = GraphQLClient.perform(WishFriendBookMutation(friendId, bookId, Optional.presentIfNotNull(format?.graphQL)), changesLibrary = false)
        changes.tryEmit(Unit)
        return data.wishFriendBook.wishFields.asDomain
    }

    /** Records who recommended a wish, replacing what was there; null forgets it. The book takes it once the library holds the story. */
    suspend fun setRecommendation(id: String, recommendation: BookRecommendation?): Wish {
        if (Showcase.isOn) WishlistFixtures.wishes.firstOrNull { it.id == id }?.let { return it.copy(recommendation = recommendation) }
        val data = GraphQLClient.perform(SetWishRecommendationMutation(id, recommendation.graphQL), changesLibrary = false)
        changes.tryEmit(Unit)
        return data.setWishRecommendation.wishFields.asDomain
    }

    suspend fun remove(id: String) {
        if (Showcase.isOn) return
        GraphQLClient.perform(RemoveWishMutation(id), changesLibrary = false)
        changes.tryEmit(Unit)
    }
}

val WishFields.asDomain: Wish
    get() = Wish(
        id = id,
        title = title,
        authors = authors,
        format = format.asDomain,
        language = language?.asDomain,
        seriesName = seriesName,
        volume = volume,
        coverURL = coverUrl,
        isbn13 = isbn13,
        origin = Wish.Origin.entries.firstOrNull { it.name == origin.rawValue } ?: Wish.Origin.DISCOVERY,
        originLabel = originLabel,
        friendId = friendId,
        wishedAt = parseISO8601(wishedAt) ?: Instant.now(),
        genre = genre?.asDomain,
        sharedOn = sharedOn?.asShared,
        recommendation = recommendation?.let { BookRecommendation(it.recommenderName, it.comment) },
    )

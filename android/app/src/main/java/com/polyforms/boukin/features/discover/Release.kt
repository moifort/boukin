package com.polyforms.boukin.features.discover

import com.polyforms.boukin.shared.storeProductPage
import com.polyforms.boukin.graphql.type.NarratorWorkReleaseInput
import com.polyforms.boukin.graphql.type.AuthorWorkReleaseInput
import com.polyforms.boukin.graphql.type.FriendWishReleaseInput
import com.polyforms.boukin.features.book.CoverChoice
import com.polyforms.boukin.features.book.coverChoiceOf
import com.polyforms.boukin.graphql.ChooseReleaseCoverMutation
import com.polyforms.boukin.graphql.DescribeReleaseOfMutation
import com.polyforms.boukin.graphql.ReleaseCoverChoicesQuery
import com.polyforms.boukin.graphql.fragment.ReleaseFields
import com.polyforms.boukin.graphql.type.AwardWinnerReleaseInput
import com.polyforms.boukin.graphql.type.ReleaseItemInput
import com.polyforms.boukin.graphql.type.SagaVolumeReleaseInput
import com.polyforms.boukin.graphql.type.SuggestionReleaseInput
import com.polyforms.boukin.graphql.type.AwaitedState as GAwaitedState
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.graphQL
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookMedium
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.VolumeKind
import com.polyforms.boukin.shared.asDomain
import com.apollographql.apollo.api.Optional
import kotlinx.serialization.Serializable

/**
 * A book the reader does not hold — an edition awaited, an award winner, a discovery, a saga's
 * volume — as every list and its page draw it. One record, built on the server from what the
 * web found of the edition and what its page described: a tile and the page it opens read this,
 * and nothing is merged on the device.
 */
@Serializable
data class Release(
    /** The same book, format and edition, whoever shows it. */
    val key: String,
    /** Its title as shown: the edition's once found, else the original's. */
    val title: String,
    val originalTitle: String = title,
    val authors: List<String>,
    /** The key of each author's page, one per name in `authors`. Null in a list kept before the server said it. */
    val authorKeys: List<String>? = null,
    /** What the book is: a novel, a manga, a recording. */
    val format: BookFormat,
    val releaseFormat: ReleaseFormat,
    /** The language of the book shown: the original's until the edition is found. */
    val language: BookLanguage? = null,
    val originalLanguage: BookLanguage? = null,
    val state: AwaitedState,
    /** Whether the web was ever searched for it. */
    val watched: Boolean = true,
    /** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Null until found. */
    val date: String? = null,
    val isbn13: String? = null,
    val coverURL: String? = null,
    /** Where to get it: the recording on Audible, the printed edition on Amazon. */
    val storeURL: String? = null,
    /**
     * Where to get it while neither of the two sells it: another platform, or its publisher's site.
     * Null when they do, and when no page is known.
     */
    val seller: Seller? = null,
    /**
     * Who announces it while it is to come: the platform for a recording, the publishing house for a
     * book. Null once out, and when nobody is known.
     */
    val announcer: String? = null,
    /** Its saga, when the server knows which: a volume announced. */
    val series: SeriesMembership? = null,
    val publisher: String? = null,
    val firstPublishedIn: Int? = null,
    val synopsis: String? = null,
    val genre: BookGenre? = null,
    val subgenres: List<String> = emptyList(),
    val pageCount: Int? = null,
    val narrators: List<String> = emptyList(),
    /** The key of each narrator's page, one per name in `narrators`. Null in a list kept before the server said it. */
    val narratorKeys: List<String>? = null,
    val durationMinutes: Int? = null,
    /** Whether its page's description is kept and fresh; false, opening its page asks for it. */
    val described: Boolean = false,
) {
    /** Who sells it when neither Audible nor Amazon does, and its page there. */
    @Serializable
    data class Seller(val name: String, val url: String)

    /** Drawn as the shelves draw a book, on its tile and on its page alike. A recording says no medium. */
    fun book(id: String): Book = Book(
        id = id,
        title = title,
        authors = authors,
        // What the hero's author and « Lu par » lines open.
        authorKeys = authorKeys,
        format = format,
        media = if (format == BookFormat.AUDIOBOOK) emptyList() else listOf(BookMedium.PRINT),
        coverURL = coverURL,
        status = ReadingStatus.TO_READ,
        publisher = publisher,
        firstPublishedIn = firstPublishedIn,
        synopsis = synopsis,
        genre = genre,
        subgenres = subgenres,
        pageCount = pageCount,
        isbn13 = isbn13,
        language = language,
        series = series,
        narrators = narrators,
        narratorKeys = narratorKeys,
        durationMinutes = durationMinutes,
    )

    companion object {
        /** A release known only by what a list or a fixture says of it: nothing described yet. */
        fun listed(
            key: String,
            title: String,
            authors: List<String>,
            releaseFormat: ReleaseFormat,
            state: AwaitedState,
            originalTitle: String? = null,
            format: BookFormat? = null,
            language: BookLanguage? = null,
            originalLanguage: BookLanguage? = null,
            watched: Boolean = true,
            date: String? = null,
            isbn13: String? = null,
            coverURL: String? = null,
            storeURL: String? = null,
            series: SeriesMembership? = null,
        ) = Release(
            key = key,
            title = title,
            originalTitle = originalTitle ?: title,
            authors = authors,
            format = format ?: if (releaseFormat == ReleaseFormat.AUDIOBOOK) BookFormat.AUDIOBOOK else BookFormat.BOOK,
            releaseFormat = releaseFormat,
            language = language,
            originalLanguage = originalLanguage,
            state = state,
            watched = watched,
            date = date,
            isbn13 = isbn13,
            coverURL = coverURL,
            storeURL = storeURL,
            series = series,
        )
    }
}

/** The release as the server sends it, in every list and on every page. */
val ReleaseFields.asRelease: Release
    get() = Release(
        key = key,
        title = title,
        originalTitle = originalTitle,
        authors = authors,
        authorKeys = authorKeys,
        format = format.asDomain,
        releaseFormat = releaseFormat.asRelease(),
        language = language?.asDomain,
        originalLanguage = originalLanguage?.asDomain,
        state = when (state) {
            GAwaitedState.AVAILABLE -> AwaitedState.AVAILABLE
            GAwaitedState.ANNOUNCED -> AwaitedState.ANNOUNCED
            else -> AwaitedState.UNANNOUNCED
        },
        watched = watched,
        date = date,
        isbn13 = isbn13,
        coverURL = coverUrl,
        storeURL = storeUrl?.storeProductPage,
        seller = seller?.let { Release.Seller(it.name, it.url) },
        announcer = announcer,
        series = series?.let { series -> series.seriesId?.let { SeriesMembership(it, series.name, series.volume, VolumeKind.MAIN) } },
        publisher = publisher,
        firstPublishedIn = firstPublishedIn,
        synopsis = synopsis,
        genre = genre?.asDomain,
        subgenres = subgenres,
        pageCount = pageCount,
        narrators = narrators,
        narratorKeys = narratorKeys,
        durationMinutes = durationMinutes,
        described = described,
    )

/** What a list showed a release as, which its page asks the server to describe. */
sealed interface ReleaseItem {
    data class AwaitedEdition(val id: String) : ReleaseItem
    data class AwardWinner(val key: String, val format: ReleaseFormat) : ReleaseItem
    data class AcclaimedBook(val key: String, val format: ReleaseFormat) : ReleaseItem
    data class Suggestion(val id: String, val format: ReleaseFormat) : ReleaseItem
    data class SagaVolume(val seriesId: String, val number: Int) : ReleaseItem
    data class Wish(val id: String) : ReleaseItem

    /**
     * A book an author's page offers to discover, by the author's key and its title in the
     * bibliography of the reader's language, or a work their release watch found: the recording
     * when `format` says so.
     */
    data class AuthorWork(val authorKey: String, val title: String, val format: ReleaseFormat = ReleaseFormat.BOOK) : ReleaseItem

    /** A recording a narrator's page offers, as its rail lists it. */
    data class NarratorWork(val narratorKey: String, val title: String) : ReleaseItem

    /** A book on a friend's wishlist: described as the reader's own wishes are, the friendship checked by the server. */
    data class FriendWish(val friendId: String, val id: String) : ReleaseItem
}

private val ReleaseItem.input: ReleaseItemInput
    get() = when (this) {
        is ReleaseItem.AwaitedEdition -> ReleaseItemInput(awaitedEditionId = Optional.present(id))
        is ReleaseItem.AwardWinner -> ReleaseItemInput(awardWinner = Optional.present(AwardWinnerReleaseInput(format = format.graphQL, key = key)))
        is ReleaseItem.AcclaimedBook -> ReleaseItemInput(acclaimedBook = Optional.present(
            com.polyforms.boukin.graphql.type.AcclaimedBookReleaseInput(key = key, format = format.graphQL)))
        is ReleaseItem.Suggestion -> ReleaseItemInput(suggestion = Optional.present(SuggestionReleaseInput(format = format.graphQL, id = id)))
        is ReleaseItem.SagaVolume -> ReleaseItemInput(sagaVolume = Optional.present(SagaVolumeReleaseInput(number = number, seriesId = seriesId)))
        is ReleaseItem.Wish -> ReleaseItemInput(wishId = Optional.present(id))
        is ReleaseItem.FriendWish -> ReleaseItemInput(friendWish = Optional.present(FriendWishReleaseInput(friendId = friendId, wishId = id)))
        is ReleaseItem.AuthorWork -> ReleaseItemInput(authorWork = Optional.present(
            AuthorWorkReleaseInput(authorKey = authorKey, format = Optional.present(format.graphQL), title = title),
        ))
        is ReleaseItem.NarratorWork -> ReleaseItemInput(narratorWork = Optional.present(NarratorWorkReleaseInput(narratorKey = narratorKey, title = title)))
    }

/** The release's own requests: its description, and the covers any reader may pick for it. */
object ReleaseApi {
    suspend fun editionKey(book: Book): String {
        val edition = com.polyforms.boukin.graphql.type.EditionInput(
            title = book.title, author = Optional.presentIfNotNull(book.authors.firstOrNull()),
            language = (book.language ?: BookLanguage.app ?: BookLanguage.FR).graphQL,
            format = if (book.format == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK.graphQL else ReleaseFormat.BOOK.graphQL,
        )
        return GraphQLClient.perform(com.polyforms.boukin.graphql.ReleaseOfEditionMutation(edition), changesLibrary = false).releaseOfEdition
    }

    /** The model looks the book up on the web the first time anybody opens it: about ten seconds. */
    suspend fun describe(item: ReleaseItem): Release =
        GraphQLClient.perform(DescribeReleaseOfMutation(item.input), changesLibrary = false)
            .describeReleaseOf.releaseFields.asRelease

    /** The covers any reader may pick for the release, the one drawn now first. Free: no model call. */
    suspend fun coverChoices(key: String, drawn: String?): List<CoverChoice> =
        GraphQLClient.fetch(ReleaseCoverChoicesQuery(key, Optional.presentIfNotNull(drawn)))
            .releaseCoverChoices.mapNotNull { coverChoiceOf(it.source, it.url, it.current) }

    /** Draws the release with the cover picked, for every reader. Answers the cover now drawn. */
    suspend fun chooseCover(key: String, url: String): String =
        GraphQLClient.perform(ChooseReleaseCoverMutation(key, url)).chooseReleaseCover
}

/** What picking a cover for a book nobody here holds asks of the server. */
interface ReleaseCoverClient {
    suspend fun keyOf(book: Book): String = ReleaseApi.editionKey(book)
    suspend fun choices(key: String, drawn: String?): List<CoverChoice>

    /** Answers the cover now drawn, for every reader. */
    suspend fun choose(key: String, url: String): String

    companion object {
        val live: ReleaseCoverClient = object : ReleaseCoverClient {
            override suspend fun choices(key: String, drawn: String?) = ReleaseApi.coverChoices(key, drawn)
            override suspend fun choose(key: String, url: String) = ReleaseApi.chooseCover(key, url)
        }
        val preview: ReleaseCoverClient = object : ReleaseCoverClient {
            override suspend fun keyOf(book: Book) = "preview"
            override suspend fun choices(key: String, drawn: String?) = CoverChoice.previews
            override suspend fun choose(key: String, url: String) = url
        }
    }
}

package com.polyforms.shiori.features.scan

import com.polyforms.shiori.features.discover.asDomain
import com.polyforms.shiori.features.wishlist.asDomain
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.shared.parseISO8601
import com.polyforms.shiori.shared.Showcase
import com.polyforms.shiori.graphql.DraftHoldingsQuery
import com.polyforms.shiori.features.influencers.SocialPlatform
import com.polyforms.shiori.features.influencers.asShared
import com.polyforms.shiori.shared.BookRecommendation
import android.util.Base64
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.polyforms.shiori.graphql.ShelfCoversQuery
import com.polyforms.shiori.graphql.type.ShelfCoverInput
import com.polyforms.shiori.graphql.type.ShelfTileInput
import com.polyforms.shiori.graphql.type.ShelfTileRegionInput
import com.polyforms.shiori.shared.platform.scaledJpeg
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.apollographql.apollo.api.Optional
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.graphql.AddDetectedBooksMutation
import com.polyforms.shiori.graphql.DetectShelfMutation
import com.polyforms.shiori.graphql.ScanBookTitleMutation
import com.polyforms.shiori.graphql.ScanCoverMutation
import com.polyforms.shiori.graphql.ScanSharedLinkMutation
import com.polyforms.shiori.graphql.ScanVolumeMutation
import com.polyforms.shiori.graphql.SearchTitleMutation
import com.polyforms.shiori.graphql.fragment.ScannedBookRecord
import com.polyforms.shiori.graphql.type.DetectedBookInput
import com.polyforms.shiori.graphql.type.SeriesVolumeInput
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.BookMedium
import com.polyforms.shiori.shared.GraphQLClient
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.SeriesMembership
import com.polyforms.shiori.shared.asBook
import com.polyforms.shiori.shared.asDomain
import com.polyforms.shiori.shared.graphQL
import com.polyforms.shiori.shared.present

/** What the AI read off a cover, a link or a title. */
data class ScannedBook(
    val recognized: Boolean,
    val title: String? = null,
    val authors: List<String> = emptyList(),
    val format: BookFormat? = null,
    val media: List<BookMedium> = emptyList(),
    val publisher: String? = null,
    val firstPublishedIn: Int? = null,
    val synopsis: String? = null,
    val genre: BookGenre? = null,
    val subgenres: List<String> = emptyList(),
    val pageCount: Int? = null,
    val isbn13: String? = null,
    val language: BookLanguage? = null,
    val coverURL: String? = null,
    val series: SeriesMembership? = null,
    val ownedCopy: Book? = null,
    /**
     * Who posted the image, when it was a screenshot of a social network or a video platform: the
     * handle as shown, or the channel. Null on a plain cover photo, and when it was not legible.
     */
    val postedBy: String? = null,
    /** The network it was posted on, known even when who posted it was not legible. Null on a plain cover photo. */
    val postedOn: SocialPlatform? = null,
    val communityRating: com.polyforms.shiori.shared.CommunityRating? = null,
) {
    val asDraft: BookDraft
        get() = BookDraft(
            title = title ?: "",
            authors = authors,
            format = format ?: BookFormat.BOOK,
            media = media.ifEmpty { listOf(BookMedium.PRINT) },
            publisher = publisher,
            firstPublishedIn = firstPublishedIn,
            synopsis = synopsis,
            genre = genre,
            subgenres = subgenres,
            pageCount = pageCount,
            isbn13 = isbn13,
            language = BookLanguage.presumed(language, isbn13),
            coverURL = coverURL,
            series = series,
            communityRating = communityRating,
            recommendation = postedBy?.let { BookRecommendation(recommenderName = it) },
            recommendedOn = if (postedBy == null) null else postedOn,
            sharedOn = postedOn,
        )
}

/** A book a typed title may name, as the search proposes it. */
data class TitleCandidate(val title: String, val authors: List<String>, val firstPublishedIn: Int?, val seriesName: String?, val volume: Int?) {
    val id: String get() = "$title|${authors.joinToString(",")}"
    val lookUpQuery: String get() = authors.firstOrNull()?.let { "$title — $it" } ?: title
}

/** Where a spine sits in a shelf photo, as fractions of its width and height. */
data class NormalizedBox(val x: Double, val y: Double, val width: Double, val height: Double)

/** A book read off a shelf photo. */
data class DetectedBook(
    val id: Int,
    val title: String?,
    val authors: List<String>,
    val publisher: String?,
    val language: BookLanguage?,
    val format: BookFormat?,
    val media: List<BookMedium> = emptyList(),
    val seriesName: String?,
    val volume: Int?,
    val box: NormalizedBox,
    val owned: Boolean,
    /** A published cover found by its title, nothing billed; null draws the stand-in. */
    val coverURL: String? = null,
    /** Added without being shared with friends. */
    val hidden: Boolean = false,
) {
    /** What a cover on the checklist draws: the image, else the stand-in lettered from its title and author. */
    val asCoverBook: Book
        get() = Book(
            id = "detected-$id",
            title = title ?: "",
            authors = authors,
            format = format ?: BookFormat.BOOK,
            language = language,
            coverURL = coverURL,
            status = ReadingStatus.TO_READ,
        )

    val byline: String? get() = authors.ifEmpty { null }?.joinToString(", ")
    val seriesLabel: String? get() = seriesName?.let { name -> volume?.let { "$name · ${L("Tome %lld", it)}" } ?: name }
    val isNamed: Boolean get() = !title.isNullOrEmpty()
}

object ScanApi {
    private fun base64(jpeg: ByteArray) = Base64.encodeToString(jpeg, Base64.NO_WRAP)

    /**
     * What the reader keeps already of a book a scan proposes. Reads their own documents alone, so
     * the review asks again each time it is taken up.
     */
    suspend fun holdings(title: String, author: String, isbn13: String?): DraftHoldings {
        if (Showcase.isOn) return DraftHoldings()
        val holdings = GraphQLClient.fetch(
            DraftHoldingsQuery(title = title, author = author, isbn13 = Optional.presentIfNotNull(isbn13)),
        ).draftHoldings
        val wish = holdings.wish?.let { WishlistEntry.OfWish(it.wishFields.asDomain) }
        return DraftHoldings(
            ownedCopy = holdings.ownedCopy?.let { copy ->
                copy.bookSummary.asBook.copy(
                    isbn13 = copy.isbn13,
                    addedAt = parseISO8601(copy.addedAt),
                    finishedAt = parseISO8601(copy.finishedAt),
                )
            },
            wanted = listOfNotNull(wish) + holdings.awaited.map { WishlistEntry.OfEdition(it.awaitedEditionFields.asDomain) },
        )
    }

    suspend fun scan(jpeg: ByteArray): ScannedBook =
        GraphQLClient.perform(ScanCoverMutation(base64(jpeg)), changesLibrary = false).scanBook.scannedBookRecord.asDomain

    suspend fun lookUpLink(link: String): ScannedBook =
        GraphQLClient.perform(ScanSharedLinkMutation(link), changesLibrary = false).scanLink.scannedBookRecord.asDomain

    suspend fun searchTitle(title: String): List<TitleCandidate> =
        GraphQLClient.perform(SearchTitleMutation(title), changesLibrary = false).searchTitle.map {
            TitleCandidate(it.title, it.authors, it.firstPublishedIn, it.seriesName, it.volume)
        }

    suspend fun lookUpTitle(title: String): ScannedBook =
        GraphQLClient.perform(ScanBookTitleMutation(title), changesLibrary = false).scanTitle.scannedBookRecord.asDomain

    suspend fun lookUpVolume(title: String, author: String, membership: SeriesMembership, format: BookFormat, media: List<BookMedium>, language: BookLanguage?): ScannedBook =
        GraphQLClient.perform(
            ScanVolumeMutation(
                SeriesVolumeInput(
                    authors = listOf(author),
                    format = Optional.present(format.graphQL),
                    kind = membership.kind.graphQL,
                    language = language?.graphQL.present(),
                    media = if (format == BookFormat.AUDIOBOOK) Optional.Absent else Optional.present(media.map { it.graphQL }),
                    seriesId = membership.id,
                    seriesName = membership.name,
                    title = title,
                    volume = membership.volume.present(),
                ),
            ),
            changesLibrary = false,
        ).scanSeriesVolume.scannedBookRecord.asDomain

    internal fun regions(width: Int, height: Int): List<NormalizedBox> = when {
        maxOf(width, height) < 1200 -> listOf(NormalizedBox(0.0, 0.0, 1.0, 1.0))
        width >= height -> listOf(0.0, 0.44).map { NormalizedBox(it, 0.0, 0.56, 1.0) }
        else -> listOf(0.0, 0.44).map { NormalizedBox(0.0, it, 1.0, 0.56) }
    }

    private suspend fun tiles(jpeg: ByteArray) = withContext(Dispatchers.Default) {
        val image = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size)
        val width = image?.width ?: 0
        val height = image?.height ?: 0
        val regions = regions(width, height)
        regions.map { box ->
            val bytes = if (image == null || regions.size == 1) jpeg else {
                val x = (width * box.x).toInt()
                val y = (height * box.y).toInt()
                Bitmap.createBitmap(image, x, y,
                    minOf(width - x, kotlin.math.ceil(width * box.width).toInt()),
                    minOf(height - y, kotlin.math.ceil(height * box.height).toInt()),
                ).scaledJpeg(2400, 85)
            }
            ShelfTileInput(imageBase64 = base64(bytes), region = ShelfTileRegionInput(
                x = box.x, y = box.y, width = box.width, height = box.height,
            ))
        }
    }

    suspend fun detect(jpeg: ByteArray): List<DetectedBook> =
        GraphQLClient.perform(DetectShelfMutation(tiles(jpeg)), changesLibrary = false).detectShelf.mapIndexed { index, book ->
            DetectedBook(
                id = index,
                title = book.title,
                authors = book.authors,
                publisher = book.publisher,
                language = book.language?.asDomain,
                format = book.format?.asDomain,
                media = book.media.asDomain,
                seriesName = book.seriesName,
                volume = book.volume,
                box = NormalizedBox(book.box.x, book.box.y, book.box.width, book.box.height),
                owned = book.owned,
            )
        }

    suspend fun shelfCovers(books: List<DetectedBook>): List<String?> =
        GraphQLClient.fetch(ShelfCoversQuery(books.map { book ->
            ShelfCoverInput(
                title = book.title.orEmpty(), authors = book.authors,
                language = book.language?.graphQL.present(), publisher = book.publisher.present(),
                volume = book.volume.present(),
            )
        })).shelfCovers

    suspend fun addDetected(books: List<DetectedBook>): List<Book> =
        GraphQLClient.perform(
            AddDetectedBooksMutation(books.map { book ->
                DetectedBookInput(
                    coverUrl = book.coverURL.present(),
                    authors = book.authors,
                    format = book.format?.graphQL.present(),
                    hidden = Optional.present(book.hidden),
                    language = book.language?.graphQL.present(),
                    media = if (book.media.isEmpty()) Optional.Absent else Optional.present(book.media.map { it.graphQL }),
                    publisher = book.publisher.present(),
                    seriesName = book.seriesName.present(),
                    title = book.title ?: "",
                    volume = book.volume.present(),
                )
            }),
        ).addDetectedBooks.map { it.bookDetail.asBook }
}

val ScannedBookRecord.asDomain: ScannedBook
    get() = ScannedBook(
        recognized = recognized,
        title = title,
        authors = authors,
        format = format?.asDomain,
        media = media.asDomain,
        publisher = publisher,
        firstPublishedIn = firstPublishedIn,
        synopsis = synopsis,
        genre = genre?.asDomain,
        subgenres = subgenres,
        pageCount = pageCount,
        isbn13 = isbn13,
        language = language?.asDomain,
        coverURL = coverUrl,
        series = series?.let { SeriesMembership(it.id, it.name, it.volume, it.kind.asDomain) },
        // Its ISBN tells the very edition scanned again, which joins it rather than doubling it.
        ownedCopy = ownedCopy?.let { copy -> copy.bookSummary.asBook.copy(isbn13 = copy.isbn13) },
        postedBy = postedBy,
        postedOn = postedOn?.asShared,
    )

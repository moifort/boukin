package com.polyforms.boukin.features.book

import com.polyforms.boukin.features.influencers.SocialPlatform
import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.graphql.AddBookMutation
import com.polyforms.boukin.graphql.BookCoverChoicesQuery
import com.polyforms.boukin.graphql.BookQuery
import com.polyforms.boukin.graphql.QueueListeningNextMutation
import com.polyforms.boukin.graphql.BookFriendOpinionsQuery
import com.polyforms.boukin.graphql.FriendBookOpinionsQuery
import com.polyforms.boukin.shared.account.AvatarColor
import com.polyforms.boukin.shared.account.AvatarHero
import com.polyforms.boukin.graphql.BookSagaCatalogueQuery
import com.polyforms.boukin.graphql.BookSagaVolumesQuery
import com.polyforms.boukin.graphql.fragment.CatalogueSpine
import com.polyforms.boukin.graphql.type.ProposedSagaInput
import com.polyforms.boukin.features.series.SeriesProposal
import com.polyforms.boukin.graphql.ChooseBookCoverMutation
import com.polyforms.boukin.graphql.DeleteBookMutation
import com.polyforms.boukin.graphql.DescribeBookMutation
import com.polyforms.boukin.graphql.EditVocabularyQuery
import com.polyforms.boukin.graphql.RateBookMutation
import com.polyforms.boukin.graphql.RecordReadingPageMutation
import com.polyforms.boukin.graphql.SaveBookMutation
import com.polyforms.boukin.graphql.SetBookFavoriteMutation
import com.polyforms.boukin.graphql.SetBookGiftMutation
import com.polyforms.boukin.graphql.SetBookHiddenMutation
import com.polyforms.boukin.graphql.SetBookNoteMutation
import com.polyforms.boukin.graphql.SetBookRecommendationMutation
import com.polyforms.boukin.graphql.SetReadingStatusMutation
import com.polyforms.boukin.graphql.SubgenresQuery
import com.polyforms.boukin.graphql.UpdateBookMutation
import com.polyforms.boukin.graphql.type.BookEditInput
import com.polyforms.boukin.graphql.type.GiftInput
import com.polyforms.boukin.graphql.type.NewBookInput
import com.polyforms.boukin.graphql.type.RecommendationInput
import com.polyforms.boukin.graphql.type.SeriesMembershipInput
import com.polyforms.boukin.graphql.type.SeriesPlacementInput
import com.polyforms.boukin.shared.AnalyticsEvent
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookGift
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.asInput
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookMedium
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.DataChange
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.ShowcaseData
import com.polyforms.boukin.shared.asBook
import com.polyforms.boukin.shared.asOptional
import com.polyforms.boukin.shared.asVolume
import com.polyforms.boukin.shared.graphQL
import com.polyforms.boukin.shared.iso8601
import com.polyforms.boukin.shared.parseISO8601
import com.polyforms.boukin.shared.present
import com.polyforms.boukin.shared.track
import java.time.Instant
import java.time.LocalDate

data class BookVocabulary(val subgenres: List<String>, val sagas: List<String>)

/** A book about to be added: what a scan read, a form typed, or a catalogue proposed. */
data class BookDraft(
    val title: String,
    val authors: List<String> = emptyList(),
    val format: BookFormat = BookFormat.BOOK,
    val media: List<BookMedium> = listOf(BookMedium.PRINT),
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
    /**
     * Who recommended it: on a scan, whoever posted the shared screenshot. Not part of the new book's
     * input: it is recorded once the book exists, as the book page records it.
     */
    val recommendation: BookRecommendation? = null,
    /**
     * The network the shared screenshot was posted on, drawn beside whoever posted it. Never sent:
     * the server read it and kept it with the account.
     */
    val recommendedOn: SocialPlatform? = null,
    /**
     * Where the scan was shared from: the network its screenshot was posted on, whoever is then said
     * to recommend it, `OTHER` for anything else shared to the app. Null for a cover photographed.
     * Kept on the wish or the edition awaited, whose cover says it.
     */
    val sharedOn: SocialPlatform? = null,
    val status: ReadingStatus = ReadingStatus.TO_READ,
    val startedAt: Instant? = null,
    val finishedAt: Instant? = null,
    val hidden: Boolean = false,
    val rating: Double = 0.0,
    val communityRating: com.polyforms.boukin.shared.CommunityRating? = null,
    val favorite: Boolean = false,
    /** The screen the book is added from, recorded once on the new record. */
    val origin: BookOrigin? = null,
) {
    /**
     * Lands the recommendation as the reader corrected it. Somebody else named is not the account
     * of the screenshot: its network goes with it.
     */
    fun correct(corrected: BookRecommendation?): BookDraft = copy(
        recommendation = corrected,
        recommendedOn = recommendedOn.takeIf { corrected?.recommenderName == recommendation?.recommenderName },
    )

    val asInput: NewBookInput
        get() = NewBookInput(
            authors = authors.ifEmpty { null }.present(),
            coverUrl = coverURL.asOptional(),
            finishedAt = (if (status == ReadingStatus.READ) finishedAt?.let(::iso8601) else null).present(),
            firstPublishedIn = firstPublishedIn.present(),
            format = Optional.present(format.graphQL),
            genre = genre?.graphQL.present(),
            hidden = Optional.present(hidden),
            isbn13 = isbn13.asOptional(),
            language = language?.graphQL.present(),
            media = if (format == BookFormat.AUDIOBOOK) Optional.Absent else Optional.present(media.map { it.graphQL }),
            origin = origin?.asInput.present(),
            pageCount = pageCount.present(),
            publisher = publisher.asOptional(),
            series = series?.let { SeriesMembershipInput(id = it.id, kind = it.kind.graphQL, name = it.name, volume = it.volume.present()) }.present(),
            startedAt = (if (status == ReadingStatus.TO_READ) null else startedAt?.let(::iso8601)).present(),
            status = Optional.present(status.graphQL),
            subgenres = subgenres.ifEmpty { null }.present(),
            synopsis = synopsis.asOptional(),
            title = title,
        )

    /** The found draft, keeping what the reader chose: their format, media, saga, language, status, and whether friends see it. */
    fun completedBy(found: BookDraft): BookDraft = found.copy(
        title = found.title.ifEmpty { title },
        authors = found.authors.ifEmpty { authors },
        format = format,
        media = media,
        series = series ?: found.series,
        language = language ?: found.language,
        status = status,
        origin = origin,
        hidden = hidden,
    )
}

/** Where a book sits in a saga as the edit form says it. */
data class SeriesPlacement(val name: String, val volume: Int? = null, val annex: Boolean = false, val annexNumber: Int? = null)

/** A value an edit sets or clears; absent from the correction when the field is left as it was. */
sealed interface Change<out T> {
    data class Set<T>(val value: T) : Change<T>
    data object Clear : Change<Nothing>
}

private fun <T> Change<T>?.optional(): Optional<T?> = when (this) {
    null -> Optional.Absent
    is Change.Set -> Optional.present(value)
    Change.Clear -> Optional.present(null)
}

/** The fields an edit changes, and nothing else. */
data class BookCorrection(
    val title: String? = null,
    val authors: List<String>? = null,
    val format: BookFormat? = null,
    val media: List<BookMedium>? = null,
    val publisher: Change<String>? = null,
    val firstPublishedIn: Change<Int>? = null,
    val editionYear: Change<Int>? = null,
    val synopsis: Change<String>? = null,
    val genre: Change<BookGenre>? = null,
    val subgenres: List<String>? = null,
    val pageCount: Change<Int>? = null,
    val durationMinutes: Change<Int>? = null,
    val narrators: List<String>? = null,
    val isbn13: Change<String>? = null,
    val language: Change<BookLanguage>? = null,
    val series: Change<SeriesPlacement>? = null,
    val addedAt: Instant? = null,
    val startedAt: Instant? = null,
    val finishedAt: Instant? = null,
) {
    val isEmpty: Boolean get() = this == BookCorrection()

    val asInput: BookEditInput
        get() = BookEditInput(
            addedAt = Optional.presentIfNotNull(addedAt?.let(::iso8601)),
            authors = Optional.presentIfNotNull(authors),
            durationMinutes = durationMinutes.optional(),
            editionYear = editionYear.optional(),
            finishedAt = Optional.presentIfNotNull(finishedAt?.let(::iso8601)),
            firstPublishedIn = firstPublishedIn.optional(),
            format = Optional.presentIfNotNull(format?.graphQL),
            genre = when (val g = genre) {
                null -> Optional.Absent
                is Change.Set -> Optional.present(g.value.graphQL)
                Change.Clear -> Optional.present(null)
            },
            isbn13 = isbn13.optional(),
            language = when (val l = language) {
                null -> Optional.Absent
                is Change.Set -> Optional.present(l.value.graphQL)
                Change.Clear -> Optional.present(null)
            },
            media = Optional.presentIfNotNull(media?.map { it.graphQL }),
            narrators = Optional.presentIfNotNull(narrators),
            pageCount = pageCount.optional(),
            publisher = publisher.optional(),
            series = when (val s = series) {
                null -> Optional.Absent
                is Change.Set -> Optional.present(
                    SeriesPlacementInput(
                        annex = Optional.present(s.value.annex),
                        annexNumber = (if (s.value.annex) s.value.annexNumber else null).present(),
                        name = s.value.name,
                        volume = (if (s.value.annex) null else s.value.volume).present(),
                    ),
                )
                Change.Clear -> Optional.present(null)
            },
            startedAt = Optional.presentIfNotNull(startedAt?.let(::iso8601)),
            subgenres = Optional.presentIfNotNull(subgenres),
            synopsis = synopsis.optional(),
            title = Optional.presentIfNotNull(title),
        )
}

/** What a rating change asks: leave it, set it, or take it back. */
sealed interface RatingChange {
    data class Rate(val stars: Double) : RatingChange
    data object Unrate : RatingChange
}

object BookApi {
    suspend fun book(id: String): Book? {
        if (Showcase.isOn) return ShowcaseData.book(id)
        return GraphQLClient.fetch(BookQuery(id)).book?.bookDetail?.asBook
    }

    /** What the reader's friends said of the story this book tells, and the day the reader's own note was written: read apart from the book, after it, so the page draws first. */
    suspend fun friendOpinions(bookId: String): FriendOpinions {
        if (Showcase.isOn) return FriendOpinions.preview
        val data = GraphQLClient.fetch(BookFriendOpinionsQuery(bookId))
        return FriendOpinions(
            opinions = data.friendOpinions.mapNotNull { row ->
                opinion(row.userId, row.firstName, row.avatarHero?.rawValue, row.avatarColor?.rawValue, row.bookId, row.rating, row.favorite, row.note, row.saidAt)
            },
            noteDate = parseISO8601(data.book?.notedAt),
        )
    }

    /** The same conversation under a friend's book: every friend who keeps the story, that friend among them, and the reader's own note on it when they keep it too. */
    suspend fun friendBookOpinions(friendId: String, bookId: String): FriendOpinions {
        if (Showcase.isOn) return FriendOpinions.friendBookPreview
        val result = GraphQLClient.fetch(FriendBookOpinionsQuery(friendId, bookId)).friendBookOpinions
        return FriendOpinions(
            opinions = result.opinions.mapNotNull { row ->
                opinion(row.userId, row.firstName, row.avatarHero?.rawValue, row.avatarColor?.rawValue, row.bookId, row.rating, row.favorite, row.note, row.saidAt)
            },
            noteDate = parseISO8601(result.notedAt),
            note = result.note?.ifEmpty { null },
        )
    }

    /** One friend's opinion as both conversations read it. Null without a day it was said on. */
    private fun opinion(
        userId: String, firstName: String?, hero: String?, color: String?, bookId: String,
        rating: Double?, favorite: Boolean, note: String?, saidAt: String,
    ): FriendOpinion? {
        val said = parseISO8601(saidAt) ?: return null
        return FriendOpinion(
            friendId = userId,
            friendName = firstName ?: L("Un ami"),
            avatarHero = hero?.let(AvatarHero::ofGraphQL),
            avatarColor = color?.let { c -> AvatarColor.entries.firstOrNull { it.name == c.uppercase() } },
            bookId = bookId,
            rating = rating,
            favorite = favorite,
            note = note?.ifEmpty { null },
            saidAt = said,
        )
    }

    suspend fun sagaVolumes(seriesId: String, language: BookLanguage?): List<SeriesStripItem> {
        if (Showcase.isOn) {
            val screen = ShowcaseData.seriesScreen(seriesId)
            return SeriesStripItem.sagaRow(screen.owned, screen.series?.spine.orEmpty(), LocalDate.now().year, language)
        }
        val data = GraphQLClient.fetch(BookSagaVolumesQuery(seriesId))
        return sagaRow(
            data.mySeriesVolumes.map { it.bookSummary.asBook },
            data.series?.takeUnless { it.awaitingCatalogue }?.catalogueSpine,
            language,
        )
    }

    /**
     * The same row with the saga's catalogue built when nobody had built it: asked once the stored
     * read listed nothing the reader lacks. A stored catalogue answers at once; otherwise this is the
     * one grounded model call, paid once for every reader of the edition, named after the reader's
     * own volume or, for a saga they hold nothing of, `proposal`.
     */
    suspend fun cataloguedSagaVolumes(seriesId: String, language: BookLanguage?, proposal: SeriesProposal?): List<SeriesStripItem> {
        if (Showcase.isOn) return sagaVolumes(seriesId, language)
        val proposed = Optional.presentIfNotNull(proposal?.let { ProposedSagaInput(author = it.author, name = it.name) })
        val data = GraphQLClient.fetch(BookSagaCatalogueQuery(seriesId, proposed))
        return sagaRow(
            data.mySeriesVolumes.map { it.bookSummary.asBook },
            data.series?.takeUnless { it.awaitingCatalogue }?.catalogueSpine,
            language,
        )
    }

    /** A saga nobody catalogued answers with the reader's own volumes as its spine: nothing to add to them. */
    private fun sagaRow(owned: List<Book>, catalogue: CatalogueSpine?, language: BookLanguage?) = SeriesStripItem.sagaRow(
        owned = owned,
        spine = catalogue?.spine?.map { it.volumeEntry.asVolume }.orEmpty(),
        currentYear = LocalDate.now().year,
        language = language,
        catalogedAt = catalogue?.let { parseISO8601(it.catalogedAt) },
    )

    suspend fun add(draft: BookDraft): Book = GraphQLClient.perform(AddBookMutation(draft.asInput)).addBook.bookDetail.asBook

    suspend fun setStatus(id: String, status: ReadingStatus): Book =
        GraphQLClient.perform(SetReadingStatusMutation(id, status.graphQL), DataChange.BookChange(id)).setReadingStatus.bookDetail.asBook

    suspend fun recordPage(id: String, page: Int): Book {
        if (Showcase.isOn) {
            val book = ShowcaseData.book(id)
            if (book != null) return book.copy(currentPage = page, status = if (book.status == ReadingStatus.TO_READ) ReadingStatus.READING else book.status)
        }
        return GraphQLClient.perform(RecordReadingPageMutation(id, page), DataChange.BookChange(id)).recordReadingPage.bookDetail.asBook
    }

    suspend fun update(id: String, correction: BookCorrection): Book =
        GraphQLClient.perform(UpdateBookMutation(id, correction.asInput), DataChange.BookChange(id)).updateBook.bookDetail.asBook

    suspend fun coverChoices(id: String): List<CoverChoice> {
        if (Showcase.isOn) return CoverChoice.previews
        return GraphQLClient.fetch(BookCoverChoicesQuery(id)).bookCoverChoices.mapNotNull { it.asDomain }
    }

    suspend fun chooseCover(id: String, url: String?): Book =
        GraphQLClient.perform(ChooseBookCoverMutation(id, url.asOptional()), DataChange.BookChange(id)).chooseBookCover.bookDetail.asBook

    suspend fun describe(id: String): Book =
        GraphQLClient.perform(DescribeBookMutation(id), DataChange.BookChange(id)).describeBook.bookDetail.asBook

    /** One request for an edit and a rating change together; null when nothing changed. */
    suspend fun save(id: String, correction: BookCorrection, rating: RatingChange?): Book? {
        val correct = !correction.isEmpty
        val rate = (rating as? RatingChange.Rate)?.stars
        val unrate = rating == RatingChange.Unrate
        if (!correct && rate == null && !unrate) return null
        val data = GraphQLClient.perform(
            SaveBookMutation(
                id = id,
                input = correction.asInput,
                correct = correct,
                rating = Optional.presentIfNotNull(rate),
                rate = rate != null,
                unrate = unrate,
            ),
            DataChange.BookChange(id),
        )
        if (rate != null) track(AnalyticsEvent.BookRated(rate))
        return (data.removeBookRating?.bookDetail ?: data.rateBook?.bookDetail ?: data.updateBook?.bookDetail)?.asBook
    }

    suspend fun rate(id: String, stars: Double): Book {
        val data = GraphQLClient.perform(RateBookMutation(id, stars), DataChange.BookChange(id))
        track(AnalyticsEvent.BookRated(stars))
        return data.rateBook.bookDetail.asBook
    }

    suspend fun setHidden(id: String, hidden: Boolean): Book =
        GraphQLClient.perform(SetBookHiddenMutation(id, hidden), DataChange.BookChange(id)).setBookHidden.bookDetail.asBook

    /** First in the listening order: it plays next, its status unmoved. */
    suspend fun queueNext(id: String): Book {
        // The showcase keeps no server: the book stays as it shows.
        if (Showcase.isOn) ShowcaseData.book(id)?.let { return it }
        return GraphQLClient.perform(QueueListeningNextMutation(id), DataChange.BookChange(id)).queueListeningNext.bookDetail.asBook
    }

    suspend fun setFavorite(id: String, favorite: Boolean): Book =
        GraphQLClient.perform(SetBookFavoriteMutation(id, favorite), DataChange.BookChange(id)).setBookFavorite.bookDetail.asBook

    suspend fun setRecommendation(id: String, recommendation: BookRecommendation?): Book {
        return GraphQLClient.perform(SetBookRecommendationMutation(id, recommendation.graphQL), DataChange.BookChange(id))
            .setBookRecommendation.bookDetail.asBook
    }

    /** Records who gave the book, replacing what was there. Null forgets it. */
    suspend fun setGift(id: String, gift: BookGift?): Book {
        val input = gift?.let { GiftInput(giverName = it.giverName.asOptional(), message = it.message.asOptional()) }
        return GraphQLClient.perform(SetBookGiftMutation(id, Optional.present(input)), DataChange.BookChange(id)).setBookGift.bookDetail.asBook
    }

    suspend fun setNote(id: String, note: String?): Book =
        GraphQLClient.perform(SetBookNoteMutation(id, Optional.present(note)), DataChange.BookChange(id)).setBookNote.bookDetail.asBook

    suspend fun vocabulary(): BookVocabulary {
        val data = GraphQLClient.fetch(EditVocabularyQuery())
        return BookVocabulary(data.vocabulary.subgenres, data.vocabulary.sagas)
    }

    suspend fun subgenres(): List<String> = GraphQLClient.fetch(SubgenresQuery()).subgenres

    suspend fun delete(id: String) {
        GraphQLClient.perform(DeleteBookMutation(id), DataChange.BookChange(id))
    }
}

/** As the recommendation mutations take it, on a book, a wish and an edition awaited alike: null forgets the one there. */
val BookRecommendation?.graphQL: Optional<RecommendationInput?>
    get() = Optional.present(
        this?.let { RecommendationInput(comment = it.comment.asOptional(), recommenderName = it.recommenderName.asOptional()) },
    )

/**
 * What a scan's review sends as the book goes on the wish list: the words typed there, with their
 * name. A name alone, which the screenshot may have given, goes as where the book came from.
 */
val BookRecommendation?.wordsOnTheList: Optional<RecommendationInput?>
    get() = if (this?.comment.isNullOrBlank()) Optional.Absent else graphQL

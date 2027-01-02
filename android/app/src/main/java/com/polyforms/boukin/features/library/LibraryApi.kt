package com.polyforms.boukin.features.library

import com.polyforms.boukin.graphql.type.ShareListKind
import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.features.authors.FollowedAuthor
import com.polyforms.boukin.features.discover.AwardMention
import com.polyforms.boukin.features.discover.LiteraryAward
import com.polyforms.boukin.features.narrators.NarratorRow
import com.polyforms.boukin.features.series.SeriesApi
import com.polyforms.boukin.graphql.LibraryPageQuery
import com.polyforms.boukin.graphql.LibraryShelvesQuery
import com.polyforms.boukin.graphql.LovedSeriesQuery
import com.polyforms.boukin.graphql.PileQuery
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.ShowcaseLibrary
import com.polyforms.boukin.shared.asBook
import com.polyforms.boukin.shared.asDomain
import com.polyforms.boukin.shared.graphQL
import com.polyforms.boukin.shared.parseISO8601

object LibraryApi {
    suspend fun shelves(view: ShelvesView): LibraryShelves {
        if (Showcase.isOn) return ShowcaseLibrary.shelves(view)
        val data = GraphQLClient.fetch(
            LibraryShelvesQuery(
                format = Optional.presentIfNotNull(view.format?.graphQL),
                genre = Optional.presentIfNotNull(view.genre?.graphQL),
                subgenre = Optional.presentIfNotNull(view.subgenre),
                withShareLists = Optional.present(view == ShelvesView()),
            ),
        )
        val s = data.libraryShelves
        return LibraryShelves(
            formats = s.formats.map { it.asDomain },
            recent = s.recent.map { it.bookSummary.asBook },
            toRead = s.toRead.map { it.bookSummary.asBook },
            readRecently = s.readRecently.map { it.bookSummary.asBook },
            favorites = s.favorites.map { it.bookSummary.asBook },
            genres = s.genres.map { GenreShelf(it.genre.asDomain, it.count, it.cover?.coverUrl) },
            series = s.series.map { SeriesApi.followedRow(it.followedSeriesRow, it.volumes.map { v -> v.followedVolume }, it.catalogue?.catalogueSpine) },
            authors = s.authors.map {
                FollowedAuthor(it.key, it.name, it.indexLetter, it.portraitUrl, it.bookCount, it.seriesCount, it.favoriteCount, it.averageRating, parseISO8601(it.shelvedAt), emptyList(), it.favorite)
            },
            narrators = s.narrators.map { NarratorRow(it.key, it.name, it.portraitUrl) },
            influencerCount = s.influencerCount,
            shareLists = data.shareLists?.mapNotNull { shareList(it.shareListSummary) } ?: emptyList(),
        )
    }

    /** Null for a list this build does not know. */
    private fun shareList(row: com.polyforms.boukin.graphql.fragment.ShareListSummary): ShareListSummary? {
        val list = when (row.kind) {
            ShareListKind.GIFT_IDEAS -> ShareList.WISHLIST
            ShareListKind.LOVED -> ShareList.LOVED
            ShareListKind.READ_LAST_YEAR -> ShareList.READ_LAST_YEAR
            else -> return null
        }
        return ShareListSummary(list, row.count, row.books.map { SharedBook(it.coverUrl) })
    }

    /** The hearted sagas of a view, the one shelved last first. Read for a message to send alone, so never a saga whose books are all marked "do not share". */
    suspend fun lovedSeries(view: ShelvesView): List<FollowedSeries> {
        if (Showcase.isOn) return ShowcaseLibrary.lovedSeries()
        return GraphQLClient.fetch(
            LovedSeriesQuery(
                format = Optional.presentIfNotNull(view.format?.graphQL),
                genre = Optional.presentIfNotNull(view.genre?.graphQL),
                subgenre = Optional.presentIfNotNull(view.subgenre),
                shareable = Optional.present(true),
            ),
        ).libraryShelves.lovedSeries.map { SeriesApi.followedRow(it.followedSeriesRow, it.volumes.map { v -> v.followedVolume }, it.catalogue?.catalogueSpine) }
    }

    suspend fun shelfPage(query: ShelfQuery, limit: Int, after: String?): LibraryPageResult {
        if (Showcase.isOn) return ShowcaseLibrary.shelfPage(query)
        val view = query.view
        val page = GraphQLClient.fetch(
            LibraryPageQuery(
                favorite = if (query.favorite) Optional.present(true) else Optional.Absent,
                status = Optional.presentIfNotNull(query.status?.graphQL),
                format = Optional.presentIfNotNull(view.format?.graphQL),
                genre = Optional.presentIfNotNull(view.genre?.graphQL),
                subgenre = Optional.presentIfNotNull(view.subgenre),
                limit = Optional.present(limit),
                after = Optional.presentIfNotNull(after),
                shareable = if (query.shareable) Optional.present(true) else Optional.Absent,
            ),
        ).libraryPage
        return LibraryPageResult(page.books.map { it.bookSummary.asBook }, page.hasMore)
    }

    /** The pile in sections in a view. `complete` asks every book of each section rather than a rail's worth, for the pile's "Livres". */
    suspend fun pile(view: ShelvesView, complete: Boolean = false): Pile {
        if (Showcase.isOn) return ShowcaseLibrary.pile(view)
        val p = GraphQLClient.fetch(
            PileQuery(
                format = Optional.presentIfNotNull(view.format?.graphQL),
                genre = Optional.presentIfNotNull(view.genre?.graphQL),
                subgenre = Optional.presentIfNotNull(view.subgenre),
                complete = Optional.present(complete),
            ),
        ).pile
        val genres = p.genres.map { it.asDomain }.toSet()
        return Pile(
            formats = p.formats.map { it.asDomain },
            genres = BookGenre.alphabetical.filter { it in genres },
            sections = p.sections.mapNotNull { section ->
                val kind = PileSectionKind.entries.firstOrNull { it.graphQLName == section.kind.rawValue } ?: return@mapNotNull null
                PileSection(kind, section.picks.map { pick ->
                    val book = pick.book.bookSummary.asBook.copy(
                        narrators = pick.book.narrators,
                        startedAt = parseISO8601(pick.book.startedAt),
                        recommendation = pick.book.recommendation?.let { BookRecommendation(it.recommenderName) },
                        origin = pick.book.origin?.let { origin -> origin.kind.asDomain?.let { BookOrigin(it, origin.friendName) } },
                    )
                    PilePick(book, pick.award?.let { m -> LiteraryAward.of(m.award.rawValue)?.let { AwardMention(it, m.year) } })
                })
            },
        )
    }
}

package com.polyforms.boukin.features.friends

import com.polyforms.boukin.shared.storeProductPage
import com.polyforms.boukin.graphql.FriendFriendsQuery
import com.polyforms.boukin.graphql.FriendWishesQuery
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.wishlist.WishlistFixtures
import com.polyforms.boukin.features.wishlist.asDomain
import com.apollographql.apollo.api.Optional
import com.polyforms.boukin.features.series.asSeries
import com.polyforms.boukin.graphql.AcceptFriendInvitationMutation
import com.polyforms.boukin.graphql.AddFriendBookMutation
import com.polyforms.boukin.graphql.FriendBookAudioQuery
import com.polyforms.boukin.graphql.FriendBookQuery
import com.polyforms.boukin.graphql.FriendSagaVolumesQuery
import com.polyforms.boukin.graphql.FriendLibraryPageQuery
import com.polyforms.boukin.graphql.FriendRecommendationsQuery
import com.polyforms.boukin.graphql.FriendSagaPageQuery
import com.polyforms.boukin.graphql.FriendStatisticsQuery
import com.polyforms.boukin.features.home.HomeFixtures
import com.polyforms.boukin.features.home.ReadingYear
import com.polyforms.boukin.features.home.asBook
import com.polyforms.boukin.features.home.asDashboard
import com.polyforms.boukin.graphql.FriendSeriesScreenQuery
import com.polyforms.boukin.graphql.FriendsQuery
import com.polyforms.boukin.graphql.FriendsShelfQuery
import com.polyforms.boukin.graphql.InviteFriendMutation
import com.polyforms.boukin.graphql.MyShelfQuery
import com.polyforms.boukin.graphql.RemoveFriendMutation
import com.polyforms.boukin.graphql.fragment.FriendBookRow
import com.polyforms.boukin.graphql.fragment.FriendRow
import com.polyforms.boukin.graphql.fragment.FriendSagaRow
import com.polyforms.boukin.graphql.fragment.FriendsShelfEntryRow
import com.polyforms.boukin.graphql.fragment.SharedShelf
import com.polyforms.boukin.graphql.type.FriendActivityKind
import com.polyforms.boukin.graphql.type.AudioAvailability as GAudio
import com.polyforms.boukin.graphql.type.CopiedStatus as GCopied
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookSeries
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.SeriesState
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.asBook
import com.polyforms.boukin.shared.asDomain
import com.polyforms.boukin.shared.asVolume
import com.polyforms.boukin.shared.graphQL
import com.polyforms.boukin.shared.parseISO8601
import java.time.Instant
import java.time.ZoneId
import com.polyforms.boukin.graphql.type.SeriesState as GSeriesState

object FriendsApi {
    suspend fun friends(): List<Friend> {
        if (Showcase.isOn) return emptyList()
        return GraphQLClient.fetch(FriendsQuery()).friends.map { it.friendRow.asDomain }
    }

    /**
     * A friend's statistics, from the books they share: their figures and the years they read, a
     * cover per book, counted in the device time zone as the reader's own. Null for somebody who
     * is no longer a friend.
     */
    /** A friend's wishlist, the latest wished first: what their "Liste d'envies" draws. Empty for somebody no longer a friend. */
    suspend fun wishes(friendId: String): List<Wish> {
        if (Showcase.isOn) return WishlistFixtures.wishes
        return GraphQLClient.fetch(FriendWishesQuery(friendId)).friendWishes.orEmpty().map { it.wishFields.asDomain }
    }

    suspend fun statistics(friendId: String): FriendStatistics? {
        if (Showcase.isOn) return FriendStatistics(com.polyforms.boukin.DebugFixtures.dashboard, HomeFixtures.readingYears)
        val statistics = GraphQLClient.fetch(FriendStatisticsQuery(friendId, ZoneId.systemDefault().id)).friendStatistics ?: return null
        return FriendStatistics(
            dashboard = statistics.dashboard.dashboardFields.asDashboard,
            years = statistics.years.map { year ->
                ReadingYear(
                    year = year.year,
                    count = year.count,
                    books = year.books.map { book -> book.dashboardBookCard.asBook(ReadingStatus.READ).copy(genre = book.genre?.asDomain, favorite = book.favorite == true) },
                )
            },
        )
    }

    /** The Amis tab's rails for the friends chosen; none means every friend. */
    suspend fun friendsShelf(friendIds: List<String>): FriendsShelf {
        if (Showcase.isOn) return FriendsShelf()
        val shelf = GraphQLClient.fetch(FriendsShelfQuery(if (friendIds.isEmpty()) Optional.Absent else Optional.present(friendIds))).friendsShelf
        return FriendsShelf(
            reading = shelf.reading.map { it.friendsShelfEntryRow.asDomain },
            liked = shelf.liked.map { it.friendsShelfEntryRow.asDomain },
            finished = shelf.finished.map { it.friendsShelfEntryRow.asDomain },
            pile = shelf.pile.map { it.friendsShelfEntryRow.asDomain },
        )
    }

    suspend fun myShelf(): FriendProfile = GraphQLClient.fetch(MyShelfQuery()).myShelf.sharedShelf.asDomain

    /**
     * One page of a friend's library, newest first on the day each book was shelved: what their
     * "Livres" draws, under its status menu and its format pill.
     */
    /** The people a friend shares with, the reader aside; empty for a stranger. */
    suspend fun inviteFriendOfFriend(friendId: String, userId: String) {
        if (Showcase.isOn) return
        val mutation = com.polyforms.boukin.graphql.InviteFriendOfFriendMutation(friendId, userId)
        check(GraphQLClient.perform(mutation, changesLibrary = false).inviteFriendOfFriend)
    }

    suspend fun friendsOf(friendId: String): List<FriendOfFriend> {
        if (Showcase.isOn) return FriendsFixtures.friendsOfFriend
        return GraphQLClient.fetch(FriendFriendsQuery(friendId)).friendFriends.orEmpty().mapIndexed { index, person ->
            FriendOfFriend(
                id = person.userId ?: "other-$index",
                userId = person.userId,
                firstName = person.firstName,
                avatarHero = person.avatarHero?.rawValue,
                avatarColor = person.avatarColor?.rawValue,
                mutual = person.mutual,
                invited = person.invited,
            )
        }
    }

    suspend fun libraryPage(friendId: String, filter: FriendShelfFilter, format: BookFormat?, after: String?): Pair<List<FriendBook>, Boolean> {
        val page = GraphQLClient.fetch(
            FriendLibraryPageQuery(
                userId = friendId,
                status = Optional.presentIfNotNull(filter.onlyStatus?.graphQL),
                loved = if (filter == FriendShelfFilter.Loved) Optional.present(true) else Optional.Absent,
                liked = if (filter == FriendShelfFilter.Liked) Optional.present(true) else Optional.Absent,
                after = Optional.presentIfNotNull(after),
                format = Optional.presentIfNotNull(format?.graphQL),
            ),
        ).friendLibraryPage ?: return emptyList<FriendBook>() to false
        return page.books.map { it.friendBookRow.asDomain } to page.hasMore
    }

    suspend fun sagaPage(friendId: String, state: SeriesState?, loved: Boolean, after: String?): Pair<List<FriendSaga>, Boolean> {
        val page = GraphQLClient.fetch(
            FriendSagaPageQuery(
                friendId,
                Optional.presentIfNotNull(state?.let { GSeriesState.safeValueOf(it.name) }),
                if (loved) Optional.present(true) else Optional.Absent,
                Optional.presentIfNotNull(after),
            ),
        ).friendSagaPage ?: return emptyList<FriendSaga>() to false
        return page.sagas.map { it.friendSagaRow.asDomain } to page.hasMore
    }

    /** The catalogue, where the friend stands in it, and the reader's own volumes. */
    suspend fun sagaScreen(friendId: String, seriesId: String): Triple<BookSeries?, FriendSaga?, List<Book>> {
        val data = GraphQLClient.fetch(FriendSeriesScreenQuery(friendId, seriesId))
        return Triple(
            data.series?.seriesCatalogue?.asSeries,
            data.friendSaga?.friendSagaRow?.asDomain,
            data.mySeriesVolumes.map { it.bookSummary.asBook },
        )
    }

    suspend fun picks(): FriendPicks {
        if (Showcase.isOn) return FriendPicks()
        val found = GraphQLClient.fetch(FriendRecommendationsQuery()).friendRecommendations.friendRecommendationsFields
        fun lovers(friends: List<Pair<String, String?>>, many: Boolean) = FriendLovers(friends.map { FriendLovers.Lover(it.first, it.second) }, many)
        return FriendPicks(
            books = found.books.map { row ->
                val l = row.friendLovedBookLovers
                LovedBook(row.book.friendBookRow.asDomain, lovers(l.friends.map { it.userId to it.firstName }, l.lovedByMany))
            },
            sagas = found.sagas.map { row ->
                val l = row.friendLovedSagaLovers
                LovedSaga(row.saga.friendSagaRow.asDomain, lovers(l.friends.map { it.userId to it.firstName }, l.lovedByMany))
            },
            authors = found.authors.map { row ->
                val l = row.friendLovedAuthorLovers
                LovedAuthor(row.author.key, row.author.name, row.author.portraitUrl, lovers(l.friends.map { it.userId to it.firstName }, l.lovedByMany))
            },
        )
    }

    suspend fun audio(friendId: String, bookId: String): AudioAvailability? =
        when (GraphQLClient.fetch(FriendBookAudioQuery(friendId, bookId)).friendBookAudio) {
            null -> null
            GAudio.AVAILABLE -> AudioAvailability.AVAILABLE
            GAudio.UNAVAILABLE -> AudioAvailability.UNAVAILABLE
            else -> AudioAvailability.UNKNOWN
        }

    /**
     * The volumes a friend shares of a saga, in reading order, and the saga's catalogue when one is
     * built, for the series row of one of their books. Never builds one: that is a model call.
     */
    suspend fun sagaVolumes(friendId: String, seriesId: String): FriendSagaShelf {
        val data = GraphQLClient.fetch(FriendSagaVolumesQuery(friendId, seriesId))
        val catalogue = data.series?.takeUnless { it.awaitingCatalogue }?.catalogueSpine
        return FriendSagaShelf(
            volumes = data.friendSaga?.volumes?.map { it.friendBookRow.asBook }.orEmpty(),
            spine = catalogue?.spine?.map { it.volumeEntry.asVolume }.orEmpty(),
            catalogedAt = catalogue?.let { parseISO8601(it.catalogedAt) },
            mine = data.mySeriesVolumes.map { it.bookSummary.asBook },
        )
    }

    suspend fun book(friendId: String, bookId: String): FriendBook? {
        val row = GraphQLClient.fetch(FriendBookQuery(friendId, bookId)).friendBook ?: return null
        val base = row.friendBookRow.asDomain
        return base.copy(
            book = base.book.copy(
                publisher = row.publisher,
                firstPublishedIn = row.firstPublishedIn,
                synopsis = row.synopsis,
                pageCount = row.pageCount,
                durationMinutes = row.durationMinutes,
                narrators = row.narrators,
                narratorKeys = row.narratorKeys,
                isbn13 = row.isbn13,
                note = row.note,
                authorKeys = row.authorKeys,
                audibleURL = row.audibleUrl?.storeProductPage,
                amazonURL = row.amazonUrl?.storeProductPage,
                addedAt = parseISO8601(row.addedAt),
                startedAt = parseISO8601(row.startedAt),
            ),
            ownerAvatarHero = row.ownerAvatarHero?.rawValue,
            ownerAvatarColor = row.ownerAvatarColor?.rawValue,
        )
    }

    suspend fun addBook(friendId: String, bookId: String, status: CopiedStatus, format: BookFormat, hidden: Boolean): String =
        GraphQLClient.perform(
            AddFriendBookMutation(friendId, bookId, if (status == CopiedStatus.READ) GCopied.READ else GCopied.TO_READ, Optional.present(format.graphQL), Optional.present(hidden)),
        ).addFriendBook.id

    suspend fun invite(): FriendInvitation {
        val data = GraphQLClient.perform(InviteFriendMutation(), changesLibrary = false).inviteFriend
        return FriendInvitation(data.code, parseISO8601(data.expiresAt) ?: Instant.now())
    }

    suspend fun accept(code: String): Friend = GraphQLClient.perform(AcceptFriendInvitationMutation(code), changesLibrary = false).acceptFriendInvitation.friendRow.asDomain

    suspend fun remove(userId: String): Boolean = GraphQLClient.perform(RemoveFriendMutation(userId), changesLibrary = false).removeFriend
}

val FriendRow.asDomain: Friend
    get() = Friend(
        userId = userId,
        firstName = firstName,
        since = parseISO8601(since) ?: Instant.now(),
        bookCount = bookCount,
        favoriteCount = favoriteCount,
        readingCount = readingCount,
        toReadCount = toReadCount,
        readThisYear = readThisYear,
        avatarHero = avatarHero?.rawValue,
        avatarColor = avatarColor?.rawValue,
        recentActivity = recentActivity.mapNotNull { row ->
            val at = parseISO8601(row.at) ?: return@mapNotNull null
            val (kind, status) = when (row.kind) {
                FriendActivityKind.READING -> RecentActivity.Kind.READING to ReadingStatus.READING
                FriendActivityKind.READ -> RecentActivity.Kind.FINISHED to ReadingStatus.READ
                FriendActivityKind.DROPPED -> RecentActivity.Kind.DROPPED to ReadingStatus.DROPPED
                FriendActivityKind.HEARTED -> RecentActivity.Kind.HEARTED to ReadingStatus.TO_READ
                FriendActivityKind.ADDED -> RecentActivity.Kind.ADDED to ReadingStatus.TO_READ
                else -> return@mapNotNull null
            }
            RecentActivity(
                kind,
                FriendBook(Book(id = row.bookId, title = row.title, authors = emptyList(), format = row.format.asDomain, coverURL = row.coverUrl, status = status), false),
                at,
            )
        },
    )

val FriendsShelfEntryRow.asDomain: FriendsShelfEntry
    get() = FriendsShelfEntry(friendId, friendFirstName, book.friendBookRow.asDomain)

val SharedShelf.asDomain: FriendProfile
    get() = FriendProfile(
        userId = userId,
        firstName = firstName,
        reading = reading.map { it.friendBookRow.asDomain },
        pile = pile.map { it.friendBookRow.asDomain },
        favorites = favorites.map { it.friendBookRow.asDomain },
        sagas = sagas.map { it.friendSagaRow.asDomain },
        lastFinished = lastFinished?.friendBookRow?.asDomain,
        lastDropped = lastDropped?.friendBookRow?.asDomain,
        lastAdded = lastAdded?.friendBookRow?.asDomain,
        bookCount = bookCount,
        readThisYear = readThisYear,
    )

val FriendSagaRow.asDomain: FriendSaga
    get() = FriendSaga(
        id = id,
        seriesId = seriesId,
        name = name,
        isAudio = audio,
        author = author,
        language = language?.asDomain,
        ownedCount = ownedCount,
        favorite = favorite,
        favoritedAt = parseISO8601(favoritedAt),
        rating = rating,
        genre = genre?.asDomain,
        subgenre = subgenre,
        volumes = volumes.map { it.friendBookRow.asBook },
        lastActivityAt = volumes.mapNotNull { parseISO8601(it.friendBookRow.lastActivityAt) }.maxOrNull(),
        inLibrary = volumes.any { it.friendBookRow.inLibrary },
        shelvedAt = parseISO8601(shelvedAt),
        state = state.asDomain,
    )

val FriendBookRow.asDomain: FriendBook
    get() = FriendBook(asBook, inLibrary, parseISO8601(favoritedAt), parseISO8601(lastActivityAt))

val FriendBookRow.asBook: Book
    get() = Book(
        id = id,
        title = title,
        authors = authors,
        format = format.asDomain,
        genre = genre?.asDomain,
        subgenres = subgenres,
        listeningProgress = listeningProgress?.toInt(),
        language = language?.asDomain,
        series = series?.let { SeriesMembership(it.id, it.name, it.volume, it.kind.asDomain) },
        coverURL = coverUrl,
        status = status.asDomain,
        rating = rating,
        favorite = favorite,
        addedAt = parseISO8601(addedAt),
        startedAt = parseISO8601(startedAt),
        finishedAt = parseISO8601(finishedAt),
        shelvedAt = parseISO8601(shelvedAt),
    )

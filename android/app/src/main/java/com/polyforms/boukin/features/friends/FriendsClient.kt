package com.polyforms.boukin.features.friends

import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.book.FriendOpinions
import com.polyforms.boukin.features.book.BookApi
import com.polyforms.boukin.features.discover.AwaitedApi
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.DiscoveryVolume
import com.polyforms.boukin.features.discover.EditionOffer
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.wishlist.WishlistApi
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.SeriesState
import com.polyforms.boukin.shared.Volume
import java.time.Instant

/**
 * A saga as a friend holds it: the volumes they share, in reading order, and the saga's catalogue
 * (empty until somebody built it), so the row under one of their books lists every volume, as the
 * saga's screen does.
 */
data class FriendSagaShelf(
    val volumes: List<Book> = emptyList(),
    val spine: List<Volume> = emptyList(),
    val catalogedAt: Instant? = null,
    /** The reader's own volumes of it: one the friend lacks opens the reader's copy, never a page offering to add it again. */
    val mine: List<Book> = emptyList(),
)

/** Where a volume the friend lacks leads. */
sealed interface FriendLackingVolume {
    /** The reader holds it: their own copy. */
    data class Mine(val book: Book) : FriendLackingVolume

    /** Neither holds it: its page, as a book's own saga row opens it. */
    data class Unowned(val volume: DiscoveryVolume) : FriendLackingVolume
}

/** Everything the friends' screens ask of the server: `live` goes through `FriendsApi`. */
interface FriendsClient {
    suspend fun friends(): List<Friend>
    suspend fun myShelf(): FriendProfile
    /** One page of a friend's books; `loved` keeps the hearted ones, as their hearts' rail asks. */
    suspend fun libraryPage(friendId: String, filter: FriendShelfFilter, format: BookFormat?, after: String?): Pair<List<FriendBook>, Boolean>

    /** The people a friend shares with, at the foot of their page. */
    suspend fun friendsOf(friendId: String): List<FriendOfFriend> = emptyList()
    suspend fun sagaPage(friendId: String, state: SeriesState?, loved: Boolean, after: String?): Pair<List<FriendSaga>, Boolean>
    suspend fun book(friendId: String, bookId: String): FriendBook?
    suspend fun audio(friendId: String, bookId: String): AudioAvailability?
    suspend fun addBook(friendId: String, bookId: String, status: CopiedStatus, format: BookFormat, hidden: Boolean)
    suspend fun offer(friendId: String, bookId: String): EditionOffer?
    suspend fun awaitEdition(friendId: String, bookId: String, format: ReleaseFormat): AwaitedEdition
    suspend fun stopAwaiting(editionId: String)
    suspend fun inviteFriendOfFriend(friendId: String, userId: String)
    suspend fun invite(): FriendInvitation
    suspend fun accept(code: String): Friend
    suspend fun remove(userId: String)

    /** Onto the reader's wishlist: the server re-reads the friend's book. Answers the wish's id. */
    suspend fun wish(friendId: String, bookId: String, format: ReleaseFormat): String

    /** A wish taken back, from "Envies" tapped again. */
    suspend fun removeWish(wishId: String)

    /** The Amis tab's rails for the friends chosen; none means every friend. */
    suspend fun friendsShelf(friendIds: List<String>): FriendsShelf

    /** One friend's statistics page; null for somebody no longer a friend. */
    /** One friend's wishlist, the latest wished first; empty for somebody no longer a friend. */
    suspend fun wishes(friendId: String): List<Wish> = emptyList()

    suspend fun statistics(friendId: String): FriendStatistics? = null

    /** What the friends said of a friend's book, and the reader's own note. */
    suspend fun opinions(friendId: String, bookId: String): FriendOpinions = FriendOpinions()

    /** The volumes a friend shares of a saga, in reading order, and its catalogue: the series row of one of their books. */
    suspend fun sagaVolumes(friendId: String, seriesId: String): FriendSagaShelf = FriendSagaShelf()

    companion object {
        val live: FriendsClient = object : FriendsClient {
            override suspend fun friends() = FriendsApi.friends()
            override suspend fun myShelf() = FriendsApi.myShelf()
            override suspend fun libraryPage(friendId: String, filter: FriendShelfFilter, format: BookFormat?, after: String?) =
                FriendsApi.libraryPage(friendId, filter, format, after)
            override suspend fun friendsOf(friendId: String) = FriendsApi.friendsOf(friendId)
            override suspend fun sagaPage(friendId: String, state: SeriesState?, loved: Boolean, after: String?) =
                FriendsApi.sagaPage(friendId, state, loved, after)
            override suspend fun book(friendId: String, bookId: String) = FriendsApi.book(friendId, bookId)
            override suspend fun audio(friendId: String, bookId: String) = FriendsApi.audio(friendId, bookId)
            override suspend fun addBook(friendId: String, bookId: String, status: CopiedStatus, format: BookFormat, hidden: Boolean) {
                FriendsApi.addBook(friendId, bookId, status, format, hidden)
            }
            override suspend fun offer(friendId: String, bookId: String) = AwaitedApi.offer(friendId, bookId)
            override suspend fun awaitEdition(friendId: String, bookId: String, format: ReleaseFormat) = AwaitedApi.awaitEdition(friendId, bookId, format)
            override suspend fun stopAwaiting(editionId: String) = AwaitedApi.stop(editionId)
            override suspend fun inviteFriendOfFriend(friendId: String, userId: String) = FriendsApi.inviteFriendOfFriend(friendId, userId)
            override suspend fun invite() = FriendsApi.invite()
            override suspend fun accept(code: String) = FriendsApi.accept(code)
            override suspend fun remove(userId: String) {
                FriendsApi.remove(userId)
            }
            override suspend fun wish(friendId: String, bookId: String, format: ReleaseFormat) = WishlistApi.wish(friendId, bookId, format).id
            override suspend fun removeWish(wishId: String) {
                WishlistApi.remove(wishId)
            }
            override suspend fun friendsShelf(friendIds: List<String>) = FriendsApi.friendsShelf(friendIds)
            override suspend fun wishes(friendId: String) = FriendsApi.wishes(friendId)
            override suspend fun statistics(friendId: String) = FriendsApi.statistics(friendId)
            override suspend fun opinions(friendId: String, bookId: String) = BookApi.friendBookOpinions(friendId, bookId)
            override suspend fun sagaVolumes(friendId: String, seriesId: String) = FriendsApi.sagaVolumes(friendId, seriesId)
        }
    }
}

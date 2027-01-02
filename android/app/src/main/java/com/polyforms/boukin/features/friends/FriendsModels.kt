@file:UseSerializers(InstantSerializer::class)

package com.polyforms.boukin.features.friends

import java.text.Collator
import com.polyforms.boukin.features.library.components.pages.BookVerdict
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.SeriesOpinion
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.InstantSerializer
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.SeriesState
import com.polyforms.boukin.features.home.Dashboard
import com.polyforms.boukin.features.home.ReadingYear
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.account.AvatarColor
import com.polyforms.boukin.shared.account.AvatarHero
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers
import java.time.Instant
import java.time.temporal.ChronoUnit

@Serializable
data class Friend(
    val userId: String,
    val firstName: String?,
    val since: Instant,
    val bookCount: Int = 0,
    val favoriteCount: Int = 0,
    val readingCount: Int = 0,
    val toReadCount: Int = 0,
    val readThisYear: Int = 0,
    val recentActivity: List<RecentActivity> = emptyList(),
    /** The hero or colour they wear, as the server names them. A photo is never carried: it is theirs. */
    val avatarHero: String? = null,
    val avatarColor: String? = null,
) {
    val id: String get() = userId

    /** What they wear; their initials on slate without one. */
    val avatar: AccountAvatar get() = avatarOf(avatarHero, avatarColor)

    val displayName: String get() = firstName ?: L("Un lecteur")
    /** The last time anything moved on the shelf they share. Null for a friend who shares no book. */
    val lastActiveAt: Instant? get() = recentActivity.maxOfOrNull { it.date }

    val initials: String get() = displayName.split(" ").take(2).mapNotNull { it.firstOrNull() }.joinToString("").uppercase()

    companion object {
        fun seenByFriends(shelf: FriendProfile) = Friend(
            userId = shelf.userId,
            firstName = shelf.firstName,
            since = Instant.now(),
            bookCount = shelf.bookCount,
            favoriteCount = shelf.favorites.size + shelf.favoriteSagas.size,
            readingCount = shelf.reading.size,
            toReadCount = shelf.pile.size,
            readThisYear = shelf.readThisYear,
            recentActivity = shelf.recentActivity(),
        )
    }
}

/**
 * The friend whose shelf moved last first, as the Amis tab lines them up; those with nothing dated
 * close the row, by name. The server answers them by first name, which the sheets that pick a
 * friend keep.
 */
val List<Friend>.latestActiveFirst: List<Friend>
    get() {
        val names = Collator.getInstance()
        return sortedWith(
            compareByDescending<Friend> { it.lastActiveAt ?: Instant.MIN }.thenComparator { left, right -> names.compare(left.displayName, right.displayName) },
        )
    }

/** A friend's statistics page: their figures and their years read, counted on the books they share only. */
@Serializable
data class FriendStatistics(val dashboard: Dashboard, val years: List<ReadingYear>)

/** A friend's book, as their shared shelf shows it. */
@Serializable
data class FriendBook(
    val book: Book,
    val inLibrary: Boolean,
    val favoritedAt: Instant? = null,
    val lastActivityAt: Instant? = null,
    val ownerAvatarHero: String? = null,
    val ownerAvatarColor: String? = null,
) {
    val id: String get() = book.id

    val ownerAvatar: AccountAvatar get() = avatarOf(ownerAvatarHero, ownerAvatarColor)
}

/** An avatar as the server names it: a hero, else a colour, else the initials on slate. */
internal fun avatarOf(hero: String?, color: String?): AccountAvatar {
    hero?.let(AvatarHero::ofGraphQL)?.let { return AccountAvatar.Hero(it) }
    color?.let { c -> AvatarColor.entries.firstOrNull { it.name == c.uppercase() } }?.let { return AccountAvatar.Tinted(it) }
    return AccountAvatar.Initials
}

/** The Amis tab's rails: the chosen friends' books, each rail every friend together, the most recent first. */
@Serializable
data class FriendsShelf(
    val reading: List<FriendsShelfEntry> = emptyList(),
    /** The books read and liked: four stars and up, or a heart. */
    val liked: List<FriendsShelfEntry> = emptyList(),
    val finished: List<FriendsShelfEntry> = emptyList(),
    val pile: List<FriendsShelfEntry> = emptyList(),
) {
    val isEmpty: Boolean get() = reading.isEmpty() && liked.isEmpty() && finished.isEmpty() && pile.isEmpty()

    /** A removed final friend must never leave a cached shelf visible. */
    fun visibleTo(ids: List<String>) = if (ids.isEmpty()) FriendsShelf() else narrowed(ids)

    fun narrowed(to: List<String>): FriendsShelf {
        if (to.isEmpty()) return this
        fun keep(entries: List<FriendsShelfEntry>) = entries.filter { it.friendId in to }
        return FriendsShelf(keep(reading), keep(liked), keep(finished), keep(pile))
    }

    /**
     * Every friend's latest reading, one book each, for the friends who did something with a book in
     * progress in the last [days]: the most recently active first.
     */
    fun latestReadingPerFriend(days: Long = 30, now: Instant = Instant.now()): List<FriendsShelfEntry> {
        val since = now.minus(days, ChronoUnit.DAYS)
        return reading.groupBy { it.friendId }.values
            .mapNotNull { entries -> entries.maxByOrNull { it.activityDate ?: Instant.MIN } }
            .filter { (it.activityDate ?: Instant.MIN) >= since }
            .sortedByDescending { it.activityDate }
    }
}

/** A book of the Amis tab, with whose shelf it is on. */
@Serializable
data class FriendsShelfEntry(val friendId: String, val friendName: String?, val book: FriendBook) {
    /** One book can sit on two friends' shelves: the pair is the row. */
    val id: String get() = "$friendId-${book.id}"

    /**
     * The face its friend wears on the cover: the one the friends row draws, so a friend wears one
     * avatar across the tab. The shelf query leaves the book's own field empty; it stands in only
     * for a friend the row lacks.
     */
    fun avatar(among: List<Friend>): AccountAvatar = among.firstOrNull { it.userId == friendId }?.avatar ?: book.ownerAvatar

    /** When its friend last did anything with it, else when they opened it. */
    val activityDate: Instant? get() = book.lastActivityAt ?: book.book.startedAt ?: book.book.shelvedAt
}

enum class AudioAvailability { AVAILABLE, UNAVAILABLE, UNKNOWN }

enum class CopiedStatus { TO_READ, READ }

@Serializable
data class FriendSaga(
    val id: String,
    val seriesId: String,
    val name: String,
    val isAudio: Boolean = false,
    val author: String?,
    val language: BookLanguage?,
    val ownedCount: Int,
    val favorite: Boolean,
    val favoritedAt: Instant? = null,
    val rating: Double? = null,
    val genre: BookGenre?,
    val subgenre: String?,
    val volumes: List<Book> = emptyList(),
    val lastActivityAt: Instant? = null,
    val inLibrary: Boolean = false,
    val shelvedAt: Instant? = null,
    val state: SeriesState? = null,
)

@Serializable
data class FriendProfile(
    val userId: String,
    val firstName: String?,
    val reading: List<FriendBook>,
    val pile: List<FriendBook>,
    val favorites: List<FriendBook>,
    val sagas: List<FriendSaga>,
    val lastFinished: FriendBook? = null,
    val lastDropped: FriendBook? = null,
    val lastAdded: FriendBook? = null,
    val bookCount: Int = 0,
    val readThisYear: Int = 0,
) {
    val favoriteSagas: List<FriendSaga>
        get() {
            val hearted = sagas.filter { it.favorite }
            return hearted.filter { it.favoritedAt != null }.sortedByDescending { it.favoritedAt } + hearted.filter { it.favoritedAt == null }
        }

    val favoriteSagasByShelf: List<FriendSaga>
        get() = favoriteSagas.sortedWith(compareByDescending<FriendSaga> { it.shelvedAt ?: Instant.MIN }.thenBy { it.name })

    val favoritesByShelf: List<FriendBook>
        get() = favorites.sortedWith(compareByDescending<FriendBook> { it.book.shelvedAt ?: Instant.MIN }.thenBy { it.book.title })

    fun recentActivity(now: Instant = Instant.now()): List<RecentActivity> {
        val reading = reading.firstOrNull()?.let { e -> e.lastActivityAt?.let { RecentActivity(RecentActivity.Kind.READING, e, it) } }
        val finished = lastFinished?.let { e -> e.book.finishedAt?.let { RecentActivity(RecentActivity.Kind.FINISHED, e, it) } }
        val dropped = lastDropped?.let { e -> e.lastActivityAt?.let { RecentActivity(RecentActivity.Kind.DROPPED, e, it) } }
        val added = lastAdded?.let { e -> e.book.addedAt?.let { RecentActivity(RecentActivity.Kind.ADDED, e, it) } }
        val heart = favorites.mapNotNull { e -> e.favoritedAt?.let { RecentActivity(RecentActivity.Kind.HEARTED, e, it) } }.maxByOrNull { it.date }
        return listOfNotNull(reading, finished, heart, added, dropped).filter { it.isRecent(now) }
    }

    val displayName: String get() = firstName ?: L("Un lecteur")

    val isEmpty: Boolean get() = reading.isEmpty() && pile.isEmpty() && favorites.isEmpty() && sagas.isEmpty() && bookCount == 0
}

/** What a friend did last with a book. */
@Serializable
data class RecentActivity(val kind: Kind, val book: FriendBook, val date: Instant) {
    enum class Kind { READING, FINISHED, DROPPED, HEARTED, ADDED }

    val id: String get() = "${kind.name.lowercase()}-${book.id}"

    fun isRecent(now: Instant = Instant.now()): Boolean = kind == Kind.HEARTED || date >= now.minus(30, ChronoUnit.DAYS)
}

data class FriendInvitation(val code: String, val expiresAt: Instant) {
    val url: String get() = InvitationLink.url(code)
}

/** Who among the reader's friends loved something. */
@Serializable
data class FriendLovers(val friends: List<Lover>, val lovedByMany: Boolean) {
    @Serializable
    data class Lover(val userId: String, val firstName: String?) {
        val displayName: String get() = firstName ?: L("Un lecteur")
    }

    val first: Lover? get() = friends.firstOrNull()

    val caption: String
        get() {
            val first = first ?: return ""
            return when (friends.size) {
                1 -> first.displayName
                2 -> L("%@ et %@", first.displayName, friends[1].displayName)
                else -> "${first.displayName} +${friends.size - 1}"
            }
        }
}

@Serializable
data class LovedBook(val book: FriendBook, val lovers: FriendLovers) {
    val id: String get() = book.id
}

@Serializable
data class LovedSaga(val saga: FriendSaga, val lovers: FriendLovers) {
    val id: String get() = saga.id
}

@Serializable
data class LovedAuthor(val key: String, val name: String, val portraitURL: String?, val lovers: FriendLovers) {
    val id: String get() = key
}

/** "Coups de cœur de vos amis": what friends hearted and the reader holds in no format. */
@Serializable
data class FriendPicks(val books: List<LovedBook> = emptyList(), val sagas: List<LovedSaga> = emptyList(), val authors: List<LovedAuthor> = emptyList())

/**
 * A friend's saga as the Series tab's card reads it: their volumes on the strip and nothing
 * between them, their heart and their stars. "5 sur 5 lus" counts the volumes on their shelf,
 * never the shared catalogue.
 */
val FriendSaga.asFollowedSeries: FollowedSeries
    get() = FollowedSeries(
        seriesId = seriesId,
        name = name,
        isAudio = isAudio,
        author = author,
        language = language,
        state = state,
        genre = genre,
        ownedCount = ownedCount,
        shelvedAt = shelvedAt,
        volumes = volumes,
        strip = volumes.map { SeriesStripItem.Owned(it) },
        opinion = SeriesOpinion(seriesId, rating, favorite),
    )

/** Somebody a friend shares with, as their page shows them. Only mutual friends can be opened. */
@Serializable
data class FriendOfFriend(
    val id: String,
    val userId: String? = null,
    val firstName: String? = null,
    val avatarHero: String? = null,
    val avatarColor: String? = null,
    /** Also the reader's friend. */
    val mutual: Boolean,
    val invited: Boolean = false,
    @kotlinx.serialization.Transient val sending: Boolean = false,
    @kotlinx.serialization.Transient val confirming: Boolean = false,
) {
    val canInvite get() = !mutual && !invited && !sending && userId != null

    /** Already invited: the invitation may leave again. */
    val canResend get() = !mutual && invited && !sending && userId != null
    val avatar: AccountAvatar get() = avatarOf(avatarHero, avatarColor)
    val displayName: String get() = firstName ?: L("Un lecteur")
}

/** Which of a friend's books their "Livres" opens on: every one, one status, the ones they liked or the ones they love — what a rail of the Amis tab shows. */
sealed interface FriendShelfFilter {
    data object All : FriendShelfFilter
    data class Status(val status: ReadingStatus) : FriendShelfFilter

    /** Read, and given four stars and up or a heart. */
    data object Liked : FriendShelfFilter
    data object Loved : FriendShelfFilter

    companion object {
        /** One status, or every book when none is chosen. */
        fun keeping(status: ReadingStatus?): FriendShelfFilter = if (status == null) All else Status(status)
    }
}

/** The one status kept, when the filter is one. */
val FriendShelfFilter.onlyStatus: ReadingStatus? get() = (this as? FriendShelfFilter.Status)?.status

/** What the friend thought of the books kept, when the filter is that. */
val FriendShelfFilter.verdict: BookVerdict?
    get() = when (this) {
        FriendShelfFilter.Liked -> BookVerdict.LIKED
        FriendShelfFilter.Loved -> BookVerdict.LOVED
        FriendShelfFilter.All, is FriendShelfFilter.Status -> null
    }

/** The books a friend liked or loved are few: nothing to narrow. */
val FriendShelfFilter.showsStatusMenu: Boolean get() = verdict == null

/** The last visible page, including its independently refreshed people. */
@Serializable
internal data class FriendPageSnapshot(
    val friend: Friend,
    val statistics: FriendStatistics? = null,
    val people: List<FriendOfFriend> = emptyList(),
) {
    companion object {
        fun initial(id: String, page: FriendPageSnapshot?, rows: () -> List<Friend>): FriendPageSnapshot? =
            page?.takeIf { it.friend.userId == id }
                ?: rows().firstOrNull { it.userId == id }?.let { FriendPageSnapshot(it) }
    }
}

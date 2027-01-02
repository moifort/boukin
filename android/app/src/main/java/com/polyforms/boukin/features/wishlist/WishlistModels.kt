@file:UseSerializers(InstantSerializer::class)

package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.influencers.SocialPlatform
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.InstantSerializer
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SnapshotCache
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers
import java.time.Instant

/** A book the reader wants, from a friend, a discovery, an award, an author or a scan. */
@Serializable
data class Wish(
    val id: String,
    val title: String,
    val authors: List<String>,
    val format: BookFormat,
    val language: BookLanguage?,
    val seriesName: String?,
    val volume: Int?,
    val coverURL: String?,
    val isbn13: String?,
    val origin: Origin,
    val originLabel: String?,
    val friendId: String?,
    val wishedAt: Instant,
    /** Its genre, kept from the page it was wished from: what the pills narrow the list by. */
    val genre: BookGenre? = null,
    /**
     * For a scan, the network its screenshot was posted on, `OTHER` for what was shared to the app
     * from anywhere else. Null for a cover photographed.
     */
    val sharedOn: SocialPlatform? = null,
    /**
     * Who recommended it and what they said of it, as the reader wrote them, else whom the scan's
     * review named. Null for a friend's book the reader wrote nothing of.
     */
    val recommendation: BookRecommendation? = null,
) {
    enum class Origin { FRIEND, DISCOVERY, AWARD, AUTHOR, SCAN, GOODREADS }

    /**
     * Who recommended it: whom the reader named, else the friend it was seen at, else whom the scan's
     * review named, as the account that posted a shared screenshot.
     */
    val recommendedBy: String?
        get() = recommendation?.recommenderName ?: if (origin == Origin.FRIEND || origin == Origin.SCAN) originLabel else null

    /**
     * Under its cover in the pile and under its author on its page: where it came from — the
     * friend's whole name, "Auteur", else the word its source has for one book ("Découverte", the
     * award, "TikTok").
     */
    val originCaption: String
        get() = when (origin) {
            Origin.FRIEND -> originLabel ?: sourceCaption
            Origin.AUTHOR -> L("Auteur")
            Origin.DISCOVERY, Origin.AWARD, Origin.SCAN, Origin.GOODREADS -> sourceCaption
        }

    val cover: Book get() = Book(id = "wish-$id", title = title, authors = authors, format = format, language = language, coverURL = coverURL, status = ReadingStatus.TO_READ)

    fun draft(status: ReadingStatus): BookDraft = BookDraft(
        title = title,
        authors = authors,
        format = format,
        media = if (format == BookFormat.AUDIOBOOK) emptyList() else BookDraft(title).media,
        language = language,
        isbn13 = isbn13,
        coverURL = coverURL,
        status = status,
        origin = bookOrigin,
    )

    /** Where the book came from once it is on the shelf: where it was wished from, the wishlist being only the stop on the way. */
    val bookOrigin: BookOrigin
        get() = when (origin) {
            Origin.FRIEND -> BookOrigin(BookOrigin.Kind.FRIEND, friendName = originLabel)
            Origin.DISCOVERY, Origin.AWARD -> BookOrigin(BookOrigin.Kind.DISCOVER)
            Origin.AUTHOR -> BookOrigin(BookOrigin.Kind.AUTHOR)
            Origin.SCAN -> BookOrigin(if (sharedOn == null) BookOrigin.Kind.SCAN else BookOrigin.Kind.SHARE)
            Origin.GOODREADS -> BookOrigin(BookOrigin.Kind.GOODREADS)
        }
}

/**
 * Everything the reader would like and does not hold: the books wished for and the editions
 * awaited, cut into the sections the list draws.
 */
@Serializable
data class Wishlist(val wishes: List<Wish> = emptyList(), val awaited: List<AwaitedEdition> = emptyList()) {
    val isEmpty: Boolean get() = wishes.isEmpty() && awaited.isEmpty()

    /**
     * The last books that came onto the list, whatever they are: wished for or awaited, out or not,
     * however long ago, the latest first: the home's rail.
     */
    val recentlyAdded: List<WishlistEntry> get() = entries.take(RECENTLY_ADDED_LIMIT)

    /** The editions awaited that are out. */
    val released: List<AwaitedEdition> get() = awaited.filter { it.state == AwaitedState.AVAILABLE }

    /** Whether it holds a book a friend can buy now: "Idées cadeaux" is then a list to send. */
    val hasGiftIdeas: Boolean get() = wishes.isNotEmpty() || released.isNotEmpty()

    /** The genres on the list, as the pills offer them: alphabetical. */
    val genres: List<BookGenre>
        get() = (wishes.mapNotNull { it.genre } + awaited.mapNotNull { it.genre }).toSet().sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label })

    /** The list narrowed to a format and a genre; null keeps every one. */
    fun narrowed(format: BookFormat?, genre: BookGenre?): Wishlist = Wishlist(
        wishes.filter { (format == null || it.format == format) && (genre == null || it.genre == genre) },
        awaited.filter { (format == null || it.cover.format == format) && (genre == null || it.genre == genre) },
    )

    companion object {
        /** How many covers the home's rail holds at most. */
        const val RECENTLY_ADDED_LIMIT = 10

        /** Bump the version whenever `Wishlist` changes shape. */
        val cache get() = SnapshotCache("wishlist", 5, serializer())
    }
}

/** One cover of the wishlist, whichever way it came: a book wished for or an edition awaited. */
sealed interface WishlistEntry {
    data class OfWish(val wish: Wish) : WishlistEntry
    data class OfEdition(val edition: AwaitedEdition) : WishlistEntry

    val id: String
        get() = when (this) {
            is OfWish -> "wish-${wish.id}"
            is OfEdition -> "edition-${edition.id}"
        }

    val addedAt: Instant?
        get() = when (this) {
            is OfWish -> wish.wishedAt
            is OfEdition -> edition.addedAt
        }

    val format: ReleaseFormat
        get() = when (this) {
            is OfWish -> if (wish.format == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK
            is OfEdition -> edition.format
        }
}

/** When it came onto the list, as "Livres" files it: the day it was awaited. */
val AwaitedEdition.addedAt: Instant? get() = awaitedAt

/** Its genre, the source book's or its description's: what the pills narrow the list by. */
val AwaitedEdition.genre: BookGenre? get() = release.genre

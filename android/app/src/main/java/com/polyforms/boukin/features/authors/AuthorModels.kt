@file:UseSerializers(InstantSerializer::class)

package com.polyforms.boukin.features.authors

import com.polyforms.boukin.features.influencers.SocialPlatform
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.Release
import com.polyforms.boukin.shared.ReleaseDateText
import com.polyforms.boukin.shared.VolumeKind
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.features.book.Change
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.series.SeriesProposal
import com.polyforms.boukin.features.series.cardCoverURL
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.FollowedSeries
import com.polyforms.boukin.shared.InstantSerializer
import com.polyforms.boukin.shared.L
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers
import java.time.Instant

/** An author the reader holds books of, as the Authors shelf draws them. */
@Serializable
data class FollowedAuthor(
    override val key: String,
    override val name: String,
    override val indexLetter: String,
    override val portraitURL: String? = null,
    val bookCount: Int,
    val seriesCount: Int,
    val favoriteCount: Int,
    val averageRating: Double?,
    val shelvedAt: Instant?,
    override val books: List<Book>,
    override val favorite: Boolean = false,
    override val surname: String? = null,
) : ShelvedPerson {
    override val id: String get() = key
    override val initials: String get() = personInitials(name)
}

/** "RH" for "Robin Hobb": the first and last words' first letters. */
fun personInitials(name: String): String {
    val words = name.split(" ").filter { it.isNotEmpty() }
    val ends = if (words.size > 1) listOf(words.first(), words.last()) else words.take(1)
    return ends.mapNotNull { it.firstOrNull()?.toString() }.joinToString("").uppercase()
}

@Serializable
data class AuthorSeries(
    val id: String,
    val name: String,
    val isAudio: Boolean = false,
    val author: String,
    val volumeCount: Int?,
    val firstVolumeTitle: String?,
    val coverURL: String?,
) {
    val proposal: SeriesProposal get() = SeriesProposal(name, author)

    /** The saga as the rail offers it: its first volume, a book like the others, whose page shows the saga. */
    val firstVolume: AuthorWork
        get() = AuthorWork(firstVolumeTitle ?: name, null, coverURL, series = SeriesMembership(id, name, 1, VolumeKind.MAIN))
}

/**
 * A book the author wrote outside any saga that the reader does not hold in any language — its edition
 * in the reader's language —, a saga's first volume, or a recording a narrator's page offers.
 */
@Serializable
data class AuthorWork(
    val title: String,
    val publishedIn: Int?,
    /** The cover of that edition. Null draws the placeholder. */
    val coverURL: String?,
    /** The language of that edition, tagged on a narrator's rail when it is not the reader's. */
    val language: BookLanguage? = null,
    /** The saga it starts, for the first volume of a saga the reader holds nothing of: its page shows the saga's row. */
    val series: SeriesMembership? = null,
    /** Who wrote it, on a narrator's page, where the works are not one author's. Null on an author's page. */
    val author: String? = null,
    /** Heard rather than read: a recording. Null is a book. */
    val format: ReleaseFormat? = null,
    /**
     * `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: the day of a work announced or just out. Null on an
     * author's or a narrator's rail, whose works are out.
     */
    val date: String? = null,
    /** The drawn format the server names, for an album, a comic or a manga announced. Null on a rail, whose works say no format. */
    val drawnFormat: BookFormat? = null,
    /** Who reads it, on a recording a narrator's page or news offers: said on its page before the server describes it. */
    val narrator: String? = null,
    /** Everybody who wrote and reads it, when the list it comes from says so: its page draws them from the first frame. */
    val people: WorkPeople? = null,
) {
    val id: String get() = title

    /** The work as the rail drew it, until the server describes it for its page. */
    fun release(author: String): Release = Release(
        key = "author-work-$author-$title",
        title = title,
        authors = people?.authors ?: listOf(this.author ?: author),
        authorKeys = people?.authorKeys,
        format = if (format == ReleaseFormat.AUDIOBOOK) BookFormat.AUDIOBOOK else BookFormat.BOOK,
        releaseFormat = format ?: ReleaseFormat.BOOK,
        language = language,
        state = if (date != null && ReleaseDateText.isUpcoming(date)) AwaitedState.ANNOUNCED else AwaitedState.AVAILABLE,
        watched = false,
        date = date,
        coverURL = coverURL,
        series = series,
        firstPublishedIn = publishedIn,
        narrators = people?.narrators ?: listOfNotNull(narrator),
        narratorKeys = people?.narratorKeys,
    )
}

/** Who wrote a work and who reads it, with the key of each one's page. */
@Serializable
data class WorkPeople(
    val authors: List<String> = emptyList(),
    val authorKeys: List<String>? = null,
    val narrators: List<String> = emptyList(),
    val narratorKeys: List<String>? = null,
)

/** What a person's page shows of them, from the catalogue. */
data class PersonFacts(val nationality: String? = null, val birthYear: Int? = null, val deathYear: Int? = null, val biography: String? = null)

@Serializable
data class AuthorPage(
    val author: FollowedAuthor,
    val readCount: Int,
    val nationality: String?,
    val birthYear: Int?,
    val deathYear: Int?,
    val biography: String?,
    val sagas: List<FollowedSeries>,
    val sagasNotHeld: List<AuthorSeries>,
    val books: List<Book>,
    val booksNotHeld: List<AuthorWork>,
    val isAwaitingCatalogue: Boolean = false,
) {
    val backdropURL: String?
        get() = (sagas.map { it.cardCoverURL } + books.map { it.coverURL } + sagasNotHeld.map { it.coverURL } + booksNotHeld.map { it.coverURL })
            .firstOrNull { it != null } ?: author.portraitURL

    val facts: PersonFacts get() = PersonFacts(nationality, birthYear, deathYear, biography)

    /** Whether the reader kept a book of theirs: the heart's bubble waits for one. */
    val keepsABook: Boolean get() = (books + sagas.flatMap { it.volumes }).any { it.status != ReadingStatus.DROPPED }
}

/** An author's page to push: their key and the name to show while it loads. */
data class AuthorDestination(val key: String, val name: String, val isOffered: Boolean = false) {
    constructor(author: FollowedAuthor) : this(author.key, author.name)
}

/** A correction of a person's catalogue facts, and the portrait chosen. */
data class PersonCorrection(
    val nationality: Change<String>? = null,
    val birthYear: Change<Int>? = null,
    val deathYear: Change<Int>? = null,
    val biography: Change<String>? = null,
    val portraitURL: String? = null,
) {
    val isEmpty: Boolean get() = this == PersonCorrection()
}

/** A face the reader may give an author, a narrator or an influencer. */
data class PortraitChoice(
    val source: Source,
    val url: String,
    val isCurrent: Boolean,
    /** The network it is the profile photo of, for an influencer: named in place of the source. */
    val network: SocialPlatform? = null,
) {
    enum class Source { WIKIPEDIA, WIKIDATA, OPEN_LIBRARY, WEB }

    val id: String get() = url
}

/** An author page's shelf of books, printed or heard. */
enum class AuthorShelfFormat {
    PRINT, AUDIO;

    val label: String get() = if (this == PRINT) L("Livre") else L("Audio")
    val symbol: String get() = if (this == PRINT) "book.closed" else "headphones"
    fun holds(book: Book): Boolean = (book.format == BookFormat.AUDIOBOOK) == (this == AUDIO)
    val bookFormat: BookFormat get() = if (this == AUDIO) BookFormat.AUDIOBOOK else BookFormat.BOOK
    val releaseFormat: ReleaseFormat get() = if (this == AUDIO) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK
}

/** How the Authors shelf is ordered. */
enum class AuthorListOrder {
    RECENT, NAME, LOVED;

    val label: String
        get() = when (this) {
            NAME -> L("Alphabétique")
            RECENT -> L("Date")
            LOVED -> L("Favoris")
        }

    val icon: String
        get() = when (this) {
            NAME -> "textformat"
            RECENT -> "clock"
            LOVED -> "heart.fill"
        }
}

/** A person the reader holds books of, as the Authors and Narrators shelves draw them. */
interface ShelvedPerson {
    val id: String
    val key: String
    val name: String
    val initials: String
    val portraitURL: String?
    val books: List<Book>
    val favorite: Boolean
    val indexLetter: String
    val surname: String?
}

/** The order's label as a pill. */
val AuthorListOrder.pillLabel: String
    get() = when (this) {
        AuthorListOrder.LOVED -> L("Préférés")
        AuthorListOrder.RECENT -> L("Récents")
        AuthorListOrder.NAME -> L("A–Z")
    }

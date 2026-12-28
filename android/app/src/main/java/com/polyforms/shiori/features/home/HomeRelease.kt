package com.polyforms.shiori.features.home

import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.shared.L
import android.content.Context
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.discover.AuthorDiscovery
import com.polyforms.shiori.features.discover.DiscoveryPage
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.news.NarratorNews
import com.polyforms.shiori.features.news.UpcomingReleaseDestination
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoveryVolume
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.features.news.ReleaseSource
import com.polyforms.shiori.features.news.UpcomingRelease
import java.text.Collator
import java.text.Normalizer
import java.time.LocalDate
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.SeriesMembership
import com.polyforms.shiori.shared.VolumeKind
import kotlinx.serialization.Serializable

/** Something out or coming the Home shows: a saga's volume, or an awaited edition. */
@Serializable
sealed interface HomeRelease {
    val id: String
    val date: String?
    val name: String

    /** The title an alert names it by. */
    val title: String?

    /** The title of a recording, folded: what a narrator's news of the same recording is matched on. Null for a book. */
    val recordingTitle: String?

    /**
     * The author whose page the release's author line opens: the saga's, the edition's first, a
     * hearted author's. Null while the server has not said the key.
     */
    val authorPage: AuthorDestination?

    /** Who announces it: its house, or the store of a recording. */
    val announcer: String?
        get() = when (this) {
            is Volume -> release.volume.release?.announcer
            is Awaited -> edition.release.announcer
            is Announced -> release.announcer
        }

    /**
     * Its cover's label in "Prochaines sorties": the day in a calendar leaf, as Découvrir's "Sorties à
     * venir", and in the foot "Disponible" once out, "Annoncé" with no day known, else who announces it.
     */
    val posterLabel: PosterLabel
        get() {
            val date = date
            val caption = when {
                date == null -> L("Annoncé")
                !ReleaseDateText.isUpcoming(date) -> L("Disponible")
                else -> announcer ?: ""
            }
            return PosterLabel(caption, releaseDate = date)
        }

    @Serializable
    data class Volume(val release: DiscoveryVolume) : HomeRelease {
        override val id: String get() = release.id
        override val date: String? get() = release.volume.date
        override val name: String get() = release.saga.series.name
        override val title: String? get() = release.volume.title
        override val recordingTitle: String? get() = release.volume.title.titleKey.takeIf { release.saga.series.isAudio }
        override val authorPage: AuthorDestination?
            get() {
                val series = release.saga.series
                return AuthorDestination(series.authorKey ?: return null, series.author ?: return null)
            }
    }

    @Serializable
    data class Awaited(val edition: AwaitedEdition) : HomeRelease {
        override val id: String get() = "awaited-${edition.id}"
        override val date: String? get() = edition.date
        override val name: String get() = edition.title
        override val title: String? get() = edition.title
        override val recordingTitle: String? get() = edition.title.titleKey.takeIf { edition.format == ReleaseFormat.AUDIOBOOK }
        override val authorPage: AuthorDestination?
            get() {
                val release = edition.release
                return AuthorDestination(release.authorKeys?.firstOrNull() ?: return null, release.authors.firstOrNull() ?: return null)
            }
    }

    /** A favourite author's news the rows above do not hold: opened as Actualités opens it. */
    @Serializable
    data class Announced(val release: UpcomingRelease) : HomeRelease {
        override val id: String get() = "announced-${release.id}"
        override val date: String? get() = release.date
        override val name: String get() = release.title ?: release.seriesName ?: ""
        override val title: String? get() = release.title
        override val recordingTitle: String? get() = release.title?.titleKey?.takeIf { release.format == BookFormat.AUDIOBOOK }
        override val authorPage: AuthorDestination? get() = UpcomingReleaseDestination.author(release)
    }
}

/** A release alert tapped, which the home's hero turns to: two taps on the same alert are two, so it is compared by identity. */
class HeroFocus(
    /** What the alert said; null when it is not known. */
    val alert: String?,
) {
    /** Whether the alert names this release: every one quotes its title, in the reader's language. */
    fun names(release: HomeRelease): Boolean {
        val alert = alert ?: return false
        val title = release.title?.takeIf { it.isNotEmpty() } ?: return false
        return listOf("« $title »", "\"$title\"").any { alert.contains(it, ignoreCase = true) }
    }

    /** Whether it told a recording rather than a book. */
    val tellsRecording: Boolean get() = alert != null && (alert.endsWith("en livre audio.") || alert.endsWith("as an audiobook."))
}

/** What the home's releases are drawn from: Découvrir's rows and the editions awaited, in both formats. */
class HomeReleaseSources(
    val books: DiscoveryPage,
    val audiobooks: DiscoveryPage,
    val awaited: List<AwaitedEdition>,
    /** The recordings of the narrators the reader hearted, out lately: their morning alert opens the home too. */
    narrated: List<NarratorNews> = emptyList(),
) {
    val announced: List<UpcomingRelease> = favouriteAuthorsNews(books.authors, audiobooks.authors, awaited) + narrated.map(::narratorsNews)
}

/** A narrator's recording out, in the shape Actualités gives a narrator's release, so the home opens it as it does: on the narrator. */
internal fun narratorsNews(news: NarratorNews) = UpcomingRelease(
    id = "narrator~${news.id}",
    source = ReleaseSource.NARRATOR,
    format = BookFormat.AUDIOBOOK,
    title = news.title,
    authors = news.authors,
    date = news.date,
    coverURL = news.coverURL,
    seriesName = null,
    volume = null,
    author = null,
    sagaRating = null,
    sagaFavorite = false,
    narrator = news.narrator,
    language = news.language,
    favoriteAuthor = false,
)

/**
 * The favourite authors' news, as Actualités' "Auteurs préférés" holds it: each hearted author's
 * next work and the ones out lately, found among the books or the recordings, and the editions
 * awaited of theirs, read off the Découvrir rows the server marks with the reader's hearts, so the
 * home asks nothing more for it. A work is told in the format it was found in, whose day its date
 * is, and once, as the book, when found in both. A work out is what the morning alert told: tapped,
 * it opens the home, which must show it.
 */
fun favouriteAuthorsNews(
    books: List<AuthorDiscovery>,
    audiobooks: List<AuthorDiscovery>,
    awaited: List<AwaitedEdition>,
): List<UpcomingRelease> {
    val listed = mutableSetOf<String>()
    val shelves = books.map { it to BookFormat.BOOK } + audiobooks.map { it to BookFormat.AUDIOBOOK }
    val works = shelves.filter { (row) -> row.author.favorite }.flatMap { (row, format) ->
        (listOfNotNull(row.next) + row.recent).filter { listed.add("${row.author.key}~${it.title.titleKey}") }.map { work ->
            UpcomingRelease(
                id = "author~${row.author.key}~${format.name.lowercase()}~${work.title}",
                source = ReleaseSource.AUTHOR,
                format = format,
                title = work.title,
                authors = listOf(row.author.name),
                date = work.date,
                coverURL = work.coverURL,
                seriesName = work.seriesName,
                volume = work.volume,
                author = UpcomingRelease.AuthorRef(row.author.key, row.author.name, true, row.author.portraitURL),
                sagaRating = null,
                sagaFavorite = false,
                favoriteAuthor = true,
            )
        }
    }
    val editions = awaited.filter { it.favoriteAuthor == true && it.state == AwaitedState.ANNOUNCED }.map { edition ->
        UpcomingRelease(
            id = "awaited~${edition.id}",
            source = ReleaseSource.AWAITED,
            format = edition.format.bookFormatOfRelease,
            title = edition.title,
            authors = edition.authors,
            date = edition.date,
            coverURL = edition.coverURL,
            seriesName = null,
            volume = null,
            author = null,
            sagaRating = null,
            sagaFavorite = false,
            favoriteAuthor = true,
        )
    }
    return works + editions
}

private val marks = Regex("\\p{M}+")
private val betweenWords = Regex("[^\\p{L}\\p{N}]+")

/**
 * A title folded so that two spellings of it are one: the web names a work once for its book and
 * once for its recording, and a capital, an accent or a curly apostrophe often differs between them.
 */
val String.titleKey: String
    get() = Normalizer.normalize(lowercase(), Normalizer.Form.NFD).replace(marks, "")
        .split(betweenWords).filter { it.isNotEmpty() }.joinToString("-")

private val com.polyforms.shiori.features.discover.ReleaseFormat.bookFormatOfRelease: BookFormat
    get() = if (this == com.polyforms.shiori.features.discover.ReleaseFormat.AUDIOBOOK) BookFormat.AUDIOBOOK else BookFormat.BOOK

/**
 * The favourite authors' news the rows and the editions awaited leave out — a work their own watch
 * found, an edition awaited still undated — slotted among the dated by their day, the undated after
 * everything, however many: what Actualités' "Auteurs préférés" holds is on the home too. A work out
 * since `since` joins the ones out, newest first: the morning alert told it, and its tap opens the
 * home. So does a hearted narrator's recording out since `since`. Their followed sagas' volumes and
 * the dated editions are already there.
 */
fun withFavouriteAuthorsNews(
    releases: List<HomeRelease>,
    announced: List<UpcomingRelease>,
    today: String,
    since: String = recentSince(),
): List<HomeRelease> {
    fun isComing(date: String) = date == today || ReleaseDateText.isUpcoming(date)
    // A recording the rows or the editions awaited already list stays theirs, and one told
    // twice — by its author and its narrator, or by two narrators, all hearted — is shown once.
    val recordings = releases.mapNotNull { it.recordingTitle }.toMutableSet()
    val news = announced.filter { release ->
        if (release.source == ReleaseSource.NARRATOR) {
            // A narrator's recording out since `since`, to the day: the morning alert told it. What
            // is to come stays Actualités'.
            val date = release.date ?: return@filter false
            val title = release.title ?: return@filter false
            return@filter date.length == 10 && date in since..today && recordings.add(title.titleKey)
        }
        if (!release.isFavoriteAuthor) return@filter false
        when (release.source) {
            ReleaseSource.AUTHOR -> Unit
            ReleaseSource.AWAITED -> if (release.date != null) return@filter false
            ReleaseSource.SAGA, ReleaseSource.NARRATOR -> return@filter false
        }
        val date = release.date
        if (date != null && !isComing(date) && (date.length != 10 || date < since)) return@filter false
        val title = release.title
        if (release.source != ReleaseSource.AUTHOR || release.format != BookFormat.AUDIOBOOK || title == null) return@filter true
        recordings.add(title.titleKey)
    }
    val dated = news.filter { it.date != null }.map { HomeRelease.Announced(it) }
    val undated = news.filter { it.date == null }.map { HomeRelease.Announced(it) }
    if (dated.isEmpty()) return releases + undated
    // The ones out lead, newest first; what is to come follows, soonest first: an announcement
    // takes its place among the latter.
    val collator = Collator.getInstance()
    val (out, ahead) = (releases + dated).partition { release -> release.date?.let { !isComing(it) } ?: false }
    val lately = out.sortedWith { left, right ->
        val byDate = (right.date ?: "").compareTo(left.date ?: "")
        if (byDate != 0) byDate else collator.compare(left.name, right.name)
    }
    val coming = ahead.sortedWith { left, right ->
        val l = ReleaseDateText.lastDay(left.date ?: "9999")
        val r = ReleaseDateText.lastDay(right.date ?: "9999")
        if (l != r) l.compareTo(r) else collator.compare(left.name, right.name)
    }
    return lately + coming + undated
}

/** How long a release out stays among the home's, in days. */
internal const val RECENT_DAYS = 30L

/** The first day of the window a release out stays in, `YYYY-MM-DD`. */
fun recentSince(today: LocalDate = LocalDate.now()): String = today.minusDays(RECENT_DAYS).toString()

/** A release as a cover draws it. */
fun releaseTile(release: HomeRelease): Book = when (release) {
    is HomeRelease.Awaited -> release.edition.cover
    is HomeRelease.Announced -> release.release.cover
    is HomeRelease.Volume -> {
        val series = release.release.saga.series
        val volume = release.release.volume
        Book(
            id = "release-${series.id}-${volume.number}",
            title = volume.title,
            authors = listOfNotNull(series.author),
            format = series.format,
            genre = series.genre,
            language = series.language,
            series = SeriesMembership(series.seriesId, series.name, volume.number, VolumeKind.MAIN),
            coverURL = volume.coverURL,
            status = ReadingStatus.TO_READ,
        )
    }
}

/** Ids the reader is done with, kept on the device, the latest two hundred: the releases marked seen on the Home, the cards taken in Découvrir. */
class SeenReleases(private val key: String = "home-seen-releases") {
    private val preferences get() = AppContext.get().getSharedPreferences("shiori", Context.MODE_PRIVATE)
    private fun read(): List<String> = preferences.getString(key, null)?.split("\n")?.filter { it.isNotEmpty() } ?: emptyList()
    private fun write(ids: List<String>) = preferences.edit().putString(key, ids.joinToString("\n")).apply()

    val all: Set<String> get() = read().toSet()

    fun see(id: String) = write((read().filter { it != id } + id).takeLast(LIMIT))

    fun unsee(id: String) = write(read().filter { it != id })

    /** Another account's phone from now on: nothing was seen, nothing was taken. */
    fun clear() = preferences.edit().remove(key).apply()

    companion object {
        const val LIMIT = 200

        /** The cards of Découvrir whose book was taken: gone from the page for good. */
        val takenCards: SeenReleases by lazy { SeenReleases("news-taken-cards") }
    }
}

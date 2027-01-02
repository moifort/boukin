package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.friends.takenAs
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.graphql.AwardSectionsQuery
import com.polyforms.boukin.graphql.DismissAwardWinnerMutation
import com.polyforms.boukin.graphql.ReadersChoiceQuery
import com.polyforms.boukin.graphql.ReconsiderAwardWinnerMutation
import com.polyforms.boukin.graphql.fragment.AwardWinnerFields
import com.polyforms.boukin.graphql.type.ReleaseFormat as GReleaseFormat
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.GraphQLClient
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.ReleaseDateText
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.SystemTint
import com.polyforms.boukin.shared.asDomain
import kotlinx.serialization.Serializable

/** What a discovery's buttons decide on: a suggestion, an award winner. */
interface Discovery {
    val id: String
    /** The format it is listed in. */
    val format: ReleaseFormat
    /** The formats its edition may be awaited in. */
    val awaitableFormats: List<ReleaseFormat>
    /** The formats it may be taken in: the book and its recording, whatever the format it is listed in. */
    val takenFormats: List<BookFormat> get() = BookFormat.BOOK.takenAs
    /** The formats it may be wished for in: the book, and its recording once the server knows it exists. */
    val wishableFormats: List<ReleaseFormat>
    /** The edition the reader awaits already in `format`, when they do. */
    val awaitedEditionId: String?
}

@Serializable
enum class LiteraryAward(val graphQLName: String) {
    HUGO("HUGO"), NEBULA("NEBULA"), LOCUS_SCIENCE_FICTION("LOCUS_SF"), LOCUS_FANTASY("LOCUS_FANTASY"),
    CLARKE("CLARKE"), WORLD_FANTASY("WORLD_FANTASY"), GONCOURT("GONCOURT"),

    /** The vote of Goodreads' readers, which has a rail of its own. */
    GOODREADS("GOODREADS");

    val displayName: String
        get() = when (this) {
            HUGO -> L("Prix Hugo")
            NEBULA -> L("Prix Nebula")
            LOCUS_SCIENCE_FICTION -> L("Prix Locus de la science-fiction")
            LOCUS_FANTASY -> L("Prix Locus de la fantasy")
            CLARKE -> L("Prix Arthur C. Clarke")
            WORLD_FANTASY -> L("World Fantasy Award")
            GONCOURT -> L("Prix Goncourt")
            GOODREADS -> "Goodreads Choice Awards"
        }

    val shortName: String
        get() = when (this) {
            HUGO -> "Hugo"
            NEBULA -> "Nebula"
            LOCUS_SCIENCE_FICTION, LOCUS_FANTASY -> "Locus"
            CLARKE -> "Clarke"
            WORLD_FANTASY -> "World Fantasy"
            GONCOURT -> "Goncourt"
            GOODREADS -> "Goodreads"
        }

    val stripName: String get() = if (this == WORLD_FANTASY) "WFA" else shortName

    companion object {
        fun of(name: String) = entries.firstOrNull { it.graphQLName == name }
    }
}

@Serializable
data class AwardMention(
    val award: LiteraryAward,
    val year: Int,
    /** What the readers' vote crowned it in; null for a jury's prize. */
    val category: ReadersChoiceCategory? = null,
)

/**
 * A category of the Goodreads Choice Awards, spelled as the server spells it, so one it adds is
 * left unnamed rather than misread.
 */
@Serializable
enum class ReadersChoiceCategory {
    FICTION, HISTORICAL_FICTION, MYSTERY_THRILLER, ROMANCE, ROMANTASY, FANTASY, SCIENCE_FICTION, HORROR, DEBUT_NOVEL,
    AUDIOBOOK, YOUNG_ADULT_FANTASY, YOUNG_ADULT_FICTION, NONFICTION, MEMOIR, HISTORY_BIOGRAPHY;

    /** Its name, under the year between the laurels. */
    val displayName: String
        get() = when (this) {
            FICTION -> L("Roman")
            HISTORICAL_FICTION -> L("Roman historique")
            MYSTERY_THRILLER -> L("Thriller")
            ROMANCE -> L("Romance")
            ROMANTASY -> L("Romantasy")
            FANTASY -> L("Fantasy")
            SCIENCE_FICTION -> L("Science-fiction")
            HORROR -> L("Horreur")
            DEBUT_NOVEL -> L("Premier roman")
            AUDIOBOOK -> L("Livre audio")
            YOUNG_ADULT_FANTASY -> L("Fantasy jeunesse")
            YOUNG_ADULT_FICTION -> L("Roman jeunesse")
            NONFICTION -> L("Document")
            MEMOIR -> L("Mémoires")
            HISTORY_BIOGRAPHY -> L("Biographie")
        }

    companion object {
        fun of(name: String) = entries.firstOrNull { it.name == name }
    }
}

/**
 * A novel an award crowned, as its edition stands in one format and the language of the app: out,
 * announced, or not found — not found also while nobody awaited it, which `watched` tells apart.
 */
@Serializable
data class AwardWinner(
    override val id: String,
    override val format: ReleaseFormat,
    /** Newest first. */
    val mentions: List<AwardMention>,
    /** Its edition as every list and its page draw it. */
    val release: Release,
    override val awaitableFormats: List<ReleaseFormat>,
    override val awaitedEditionId: String?,
    /** The novel whatever its format, which "Pas intéressé" turns down. */
    val key: String? = null,
    /** Whether the reader holds the novel in any format. Null on a snapshot saved before it was sent. */
    val inLibrary: Boolean? = null,
    /** The formats it may be wished for in, as the server sent them: absent from a snapshot saved before the field existed. */
    val wishable: List<ReleaseFormat>? = null,
) : Discovery {
    override val wishableFormats: List<ReleaseFormat> get() = wishable ?: listOf(ReleaseFormat.BOOK)

    /** A winner known only by what a fixture says of it: nothing described yet. */
    constructor(
        id: String,
        format: ReleaseFormat,
        title: String,
        originalTitle: String,
        originalLanguage: BookLanguage?,
        authors: List<String>,
        mentions: List<AwardMention>,
        state: AwaitedState,
        watched: Boolean,
        date: String?,
        coverURL: String?,
        storeURL: String?,
        awaitableFormats: List<ReleaseFormat>,
        awaitedEditionId: String?,
        key: String? = null,
    ) : this(
        id,
        format,
        mentions,
        Release.listed(
            key = id,
            title = title,
            originalTitle = originalTitle,
            authors = authors,
            releaseFormat = format,
            originalLanguage = originalLanguage,
            state = state,
            watched = watched,
            date = date,
            coverURL = coverURL,
            storeURL = storeURL,
        ),
        awaitableFormats,
        awaitedEditionId,
        key,
    )

    /** Its title in the app's language once found, else the one it won under. */
    val title: String get() = release.title
    val originalTitle: String get() = release.originalTitle
    val originalLanguage: BookLanguage? get() = release.originalLanguage
    val authors: List<String> get() = release.authors
    val state: AwaitedState get() = release.state
    val watched: Boolean get() = release.watched
    val date: String? get() = release.date
    val coverURL: String? get() = release.coverURL
    val storeURL: String? get() = release.storeURL

    val caption: String get() = mentions.firstOrNull()?.let { "${it.award.stripName} ${it.year}" } ?: ""

    val stateLine: String
        get() = when (state) {
            AwaitedState.AVAILABLE -> L("Disponible")
            AwaitedState.ANNOUNCED -> date?.let(ReleaseDateText::coming) ?: L("Annoncé, sans date")
            AwaitedState.UNANNOUNCED -> if (format == ReleaseFormat.AUDIOBOOK) L("Pas encore en audio") else L("Non traduit")
        }

    val stateTint: SystemTint
        get() = when (state) {
            AwaitedState.AVAILABLE -> SystemTint.GREEN
            AwaitedState.ANNOUNCED -> SystemTint.ORANGE
            AwaitedState.UNANNOUNCED -> SystemTint.GRAY
        }

    /** Every prize it won, named in full, each once: "Prix Hugo 2026 · Prix Locus de la fantasy 2026". */
    val awardsLine: String get() = mentions.map { "${it.award.displayName} ${it.year}" }.distinct().joinToString(" · ")

    /** Every prize it won, in a line: "Hugo 1990 · Locus 1990". */
    val mentionsLine: String get() = mentions.map { "${it.award.shortName} ${it.year}" }.distinct().joinToString(" · ")

    /** What it was crowned in: every category of the readers' vote it won, else what its first prize crowns. */
    val categoriesLine: String
        get() {
            val voted = mentions.mapNotNull { it.category?.displayName }
            return if (voted.isEmpty()) mentions.firstOrNull()?.award?.categoryName ?: "" else voted.joinToString(" · ")
        }

    /** Drawn as the Books tab draws a book: on its tile and on its page alike. */
    val cover: Book get() = release.book("award-$id")

    val draft: BookDraft get() = BookDraft(title = originalTitle, authors = authors, format = BookFormat.BOOK, language = originalLanguage)

    /** What awaiting it sends: the cover shown stands until its edition is found. */
    val awaitedDraft: BookDraft get() = draft.copy(coverURL = coverURL)

    val pileDraft: BookDraft
        get() {
            var d = draft
            if (state != AwaitedState.UNANNOUNCED) d = d.copy(title = title, language = null, coverURL = coverURL)
            val f = if (format == ReleaseFormat.AUDIOBOOK) BookFormat.AUDIOBOOK else BookFormat.BOOK
            return d.copy(format = f, media = if (f == BookFormat.AUDIOBOOK) emptyList() else d.media, status = ReadingStatus.TO_READ)
        }
}

val List<AwardWinner>.latestFirst: List<AwardWinner> get() = sortedByDescending { it.mentions.firstOrNull()?.year ?: 0 }

@Serializable
data class AwardSection(val genre: BookGenre, val winners: List<AwardWinner>) {
    val id: String get() = genre.name
}

fun GReleaseFormat.asRelease(): ReleaseFormat = if (this == GReleaseFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK

object AwardsApi {
    suspend fun dismiss(key: String) {
        if (Showcase.isOn) return
        GraphQLClient.perform(DismissAwardWinnerMutation(key), changesLibrary = false)
    }

    suspend fun reconsider(key: String) {
        if (Showcase.isOn) return
        GraphQLClient.perform(ReconsiderAwardWinnerMutation(key), changesLibrary = false)
    }

    suspend fun sections(format: ReleaseFormat): List<AwardSection> {
        if (Showcase.isOn) return emptyList()
        return GraphQLClient.fetch(AwardSectionsQuery(format.graphQL)).awardSections.map { it.awardSectionFields }.map { section ->
            AwardSection(section.genre.asDomain, section.winners.map { it.awardWinnerFields.asDomain }.latestFirst)
        }
    }

    /** The books Goodreads' readers voted for, in the server's order. */
    suspend fun readersChoice(format: ReleaseFormat): List<AwardWinner> {
        if (Showcase.isOn) return emptyList()
        return GraphQLClient.fetch(ReadersChoiceQuery(format.graphQL)).readersChoice.map { it.awardWinnerFields.asDomain }
    }
}

/** What a prize crowns, under its year. */
val LiteraryAward.categoryName: String
    get() = when (this) {
        LiteraryAward.LOCUS_SCIENCE_FICTION -> L("Meilleur roman de SF")
        LiteraryAward.LOCUS_FANTASY -> L("Meilleur roman de fantasy")
        else -> L("Meilleur roman")
    }

/** What a mention stands for under its year: the category voted, else what the prize crowns. */
val AwardMention.categoryName: String get() = category?.displayName ?: award.categoryName

val AwardWinnerFields.asDomain: AwardWinner
    get() = AwardWinner(
        id = id,
        format = format.asRelease(),
        mentions = awards.mapNotNull { m -> LiteraryAward.of(m.award.rawValue)?.let { AwardMention(it, m.year, ReadersChoiceCategory.of(m.category.rawValue)) } },
        release = release.releaseFields.asRelease,
        awaitableFormats = awaitableFormats.mapNotNull(ReleaseFormat::of),
        awaitedEditionId = awaitedEditionId,
        key = key,
        inLibrary = inLibrary,
        wishable = wishableFormats.mapNotNull(ReleaseFormat::of),
    )

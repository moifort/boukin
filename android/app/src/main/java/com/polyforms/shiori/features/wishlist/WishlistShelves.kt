package com.polyforms.shiori.features.wishlist

import com.polyforms.shiori.features.influencers.SocialPlatform
import com.polyforms.shiori.features.influencers.recommender
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.LiteraryAward
import com.polyforms.shiori.features.home.Dashboard
import com.polyforms.shiori.features.news.NewsShelves
import com.polyforms.shiori.features.library.PileSection
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.DateText
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.book.PosterLabel
import java.time.Instant
import java.util.Locale

/**
 * Where a book of the wishlist came from, as the "Livres" page's menu narrows it and its covers say
 * it: the wish's origin, or for an edition awaited, the page it was awaited from — the
 * reader's own shelf, a friend's, a scan.
 */
enum class WishlistSource {
    LIBRARY, FRIEND, DISCOVERY, AWARD, AUTHOR, SCAN, GOODREADS;

    val label: String
        get() = when (this) {
            LIBRARY -> L("Bibliothèque")
            FRIEND -> L("Amis")
            DISCOVERY -> L("Découvertes")
            AWARD -> L("Primés")
            AUTHOR -> L("Auteurs")
            SCAN -> L("Scans")
            GOODREADS -> "Goodreads"
        }

    /**
     * Where one book came onto the list, in a word or two: what TalkBack reads beside a cover of the
     * "Livres" mosaic, whose foot may say the genre instead, and what a wish's page says it came from.
     * A scan of what was shared to the app says the network, "TikTok", else "Partagé".
     */
    fun caption(award: String? = null, sharedOn: SocialPlatform? = null): String = when (this) {
        LIBRARY -> L("Bibliothèque")
        FRIEND -> L("Un ami")
        DISCOVERY -> L("Découverte")
        AWARD -> award ?: L("Primé")
        AUTHOR -> L("Auteur")
        SCAN -> if (sharedOn != null) sharedOn.label ?: L("Partagé") else L("Scanné")
        GOODREADS -> "Goodreads"
    }
}

/** Where a wish came onto the list, as its source words it for one book. */
val Wish.sourceCaption: String
    get() = origin.source.caption(award = if (origin == Wish.Origin.AWARD) originLabel else null, sharedOn = sharedOn)

val Wish.Origin.source: WishlistSource
    get() = when (this) {
        Wish.Origin.FRIEND -> WishlistSource.FRIEND
        Wish.Origin.DISCOVERY -> WishlistSource.DISCOVERY
        Wish.Origin.AWARD -> WishlistSource.AWARD
        Wish.Origin.AUTHOR -> WishlistSource.AUTHOR
        Wish.Origin.SCAN -> WishlistSource.SCAN
        Wish.Origin.GOODREADS -> WishlistSource.GOODREADS
    }

val WishlistEntry.source: WishlistSource
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.origin.source
        is WishlistEntry.OfEdition -> edition.source
    }

/** Drawn as the shelves draw a book. */
val WishlistEntry.cover: Book
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.cover
        is WishlistEntry.OfEdition -> edition.cover
    }

val WishlistEntry.genre: BookGenre?
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.genre
        is WishlistEntry.OfEdition -> edition.genre
    }

/**
 * Who recommended it — a friend, or the account that posted the screenshot it was scanned from —:
 * what "Conseillés" and the "Livres" page sorted by "Conseillé par" go by.
 */
val WishlistEntry.recommendedBy: String?
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.recommendedBy
        is WishlistEntry.OfEdition -> edition.recommendedBy
    }?.trim()?.ifEmpty { null }

/**
 * Whom the reader named, or the account that posted the screenshot it was scanned from: whose page
 * its section of "Conseillé par" opens. Null for the friend it was seen at, who has a page of their own.
 */
val WishlistEntry.postedBy: String?
    get() = when (this) {
        is WishlistEntry.OfWish -> if (wish.recommender?.accountName == null) null else recommendedBy
        is WishlistEntry.OfEdition -> if (edition.recommender?.accountName == null) null else recommendedBy
    }

/** A recommender as a cover's foot has room for: an account's handle whole, "@lecturesdelea", a friend by their first name. */
fun recommenderLabel(name: String): String = if (name.startsWith("@")) name else PileSection.firstName(name)

/** The saga it belongs to, by name: what the "Séries" page groups by. */
val WishlistEntry.seriesName: String?
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.seriesName
        is WishlistEntry.OfEdition -> edition.release.series?.name
    }

/**
 * At its foot in one rail of the list — since when it can be had or was added —, and in the "Livres"
 * mosaic under its own way in: what that way in wants to know of it, the friend, the award, the
 * author, else the genre. An edition announced says its release day everywhere,
 * in plain white like every foot; one not to be had yet says what its
 * neighbours say, the grey telling the rest.
 */
fun WishlistEntry.foot(rail: WishlistRail, now: Instant = Instant.now()): WishlistFoot {
    val date = (this as? WishlistEntry.OfEdition)?.edition?.announcedDate
    if (date != null) return WishlistFoot(ReleaseDateText.short(date))
    val listedDay = listedAt?.let { DateText.dayMonthShort(DateText.local(it)) } ?: ""
    val text = when (rail) {
        is WishlistRail.Availability ->
            if (rail.availability == WishlistAvailability.AVAILABLE) hadSince?.let { PosterLabel.since(it, now) } ?: listedDay
            else addedAt?.let { PosterLabel.added(it, now) } ?: listedDay
        WishlistRail.Recommended, WishlistRail.Recommender -> genre?.shortLabel ?: listedDay
        is WishlistRail.Source -> when (rail.source) {
            WishlistSource.FRIEND -> friendName?.let(PileSection::firstName) ?: listedDay
            WishlistSource.AWARD -> awardName ?: listedDay
            WishlistSource.AUTHOR -> footAuthors.firstOrNull()?.let { NewsShelves.shortName(it) } ?: listedDay
            WishlistSource.LIBRARY, WishlistSource.DISCOVERY, WishlistSource.SCAN, WishlistSource.GOODREADS -> genre?.shortLabel ?: listedDay
        }
    }
    return WishlistFoot(text)
}

/** At its foot in the "Livres" mosaic: what its own way in says, whatever the page is narrowed to. */
val WishlistEntry.mosaicFoot: WishlistFoot get() = foot(WishlistRail.Source(source))

/**
 * At its foot in the home's rail, which no header sorts by way in: where it came from, "Camille",
 * "Découverte", "Bibliothèque" — an edition announced says its day instead.
 */
val WishlistEntry.homeFoot: String
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.originCaption
        is WishlistEntry.OfEdition -> edition.announcedDate?.let { ReleaseDateText.short(it) }
            ?: edition.recommendedBy.takeIf { edition.source == WishlistSource.FRIEND }
            ?: edition.sourceCaption
    }

/** The day it went on the list: wished for, or awaited. */
private val WishlistEntry.listedAt: Instant?
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.wishedAt
        is WishlistEntry.OfEdition -> edition.awaitedAt
    }

/**
 * Since when the reader could have it: the day an edition came out for them, the day a book was
 * wished for, which was always to be had.
 */
val WishlistEntry.hadSince: Instant?
    get() = (this as? WishlistEntry.OfEdition)?.edition?.let { it.availableSince ?: it.addedAt } ?: addedAt

/** What files a dated edition by its release: a month or a year alone comes after every day it holds. */
val WishlistEntry.releaseOrder: String
    get() = ((this as? WishlistEntry.OfEdition)?.edition?.date ?: "") + "~"

/** The friend it came from, whole name. */
private val WishlistEntry.friendName: String?
    get() = when (this) {
        is WishlistEntry.OfWish -> if (wish.origin == Wish.Origin.FRIEND) wish.originLabel else null
        is WishlistEntry.OfEdition -> edition.recommendedBy
    }

/**
 * The award it won, as "Hugo 2022": kept for a wish only. A wish made before the year was kept
 * holds the award's whole name, "Prix Hugo", shortened to "Hugo" to fit the foot.
 */
private val WishlistEntry.awardName: String?
    get() {
        val wish = (this as? WishlistEntry.OfWish)?.wish ?: return null
        if (wish.origin != Wish.Origin.AWARD) return null
        val label = wish.originLabel ?: return null
        return LiteraryAward.entries.firstOrNull { it.displayName == label }?.shortName ?: label
    }

private val WishlistEntry.footAuthors: List<String>
    get() = when (this) {
        is WishlistEntry.OfWish -> wish.authors
        is WishlistEntry.OfEdition -> edition.authors
    }

/** An edition awaited with no day to come out on: drawn greyed, as a volume a series still lacks. One dated stays bright under its day. */
val WishlistEntry.isUnavailable: Boolean
    get() = (this as? WishlistEntry.OfEdition)?.edition?.isUnavailable ?: false

/** Whether it can be had: the page's sections, and what a header or "Disponibles" narrows "Livres" to. A wish always can. */
val WishlistEntry.availability: WishlistAvailability
    get() = (this as? WishlistEntry.OfEdition)?.edition?.availability ?: WishlistAvailability.AVAILABLE

/**
 * Where it was awaited from: the origin the server kept, as a wish's files it — a friend's shelf,
 * Découvrir, an award, an author, a scan —, else the reader's own shelf, or a scan for a book on
 * none awaited before origins were kept.
 */
val AwaitedEdition.source: WishlistSource
    get() = when {
        origin != null -> origin.source
        recommendedBy != null && recommendation?.recommenderName == null -> WishlistSource.FRIEND
        bookId == null -> WishlistSource.SCAN
        else -> WishlistSource.LIBRARY
    }

/** Where it was awaited from, as its source words it for one book. */
val AwaitedEdition.sourceCaption: String get() = source.caption(sharedOn = sharedOn)

/** Not out and not dated: nothing to get, no day to wait for. */
val AwaitedEdition.isUnavailable: Boolean get() = availability == WishlistAvailability.UNDATED

val AwaitedEdition.availability: WishlistAvailability
    get() = when {
        state == AwaitedState.AVAILABLE -> WishlistAvailability.AVAILABLE
        announcedDate != null -> WishlistAvailability.DATED
        else -> WishlistAvailability.UNDATED
    }

/**
 * Where it stands while it is not out, as TalkBack reads it beside a cover: the day it comes, or
 * that it cannot be had — never the language it is awaited in. Out, nothing: being out is what a
 * wish normally is.
 */
val AwaitedEdition.wishlistCaption: String?
    get() {
        if (state == AwaitedState.AVAILABLE) return null
        return announcedDate?.let(ReleaseDateText::short) ?: L("Indisponible")
    }

/** Whether a book of the wishlist can be had: what the page is cut by. */
enum class WishlistAvailability {
    /** Out, or a book wished for. */
    AVAILABLE,

    /** Announced for a day. */
    DATED,

    /** Neither out nor dated. */
    UNDATED;

    /** Its section's title, and the chip "Livres" wears when opened from it. */
    val label: String
        get() = when (this) {
            AVAILABLE -> L("Disponibles")
            DATED -> L("À paraître")
            UNDATED -> L("Pas encore sortis")
        }
}

/** A rail of the wishlist page, which decides what a cover's foot says. */
sealed interface WishlistRail {
    /** What can be had, since when; what is announced, its day; what is not out, since when it is on the list. */
    data class Availability(val availability: WishlistAvailability) : WishlistRail

    /** "Conseillés": the recommender in a pill across the top, the genre at the foot. */
    data object Recommended : WishlistRail

    /** A recommender's section of "Livres" sorted by "Conseillé par": the header names them, the foot says the genre. */
    data object Recommender : WishlistRail

    /** One way in, as a cover of the "Livres" mosaic says it. */
    data class Source(val source: WishlistSource) : WishlistRail
}

/** What a cover of the wishlist says at its foot. */
data class WishlistFoot(val text: String)

/** A saga of the wishlist: the books wished for or awaited in it. */
data class WishlistSeries(val name: String, val entries: List<WishlistEntry>) {
    val id: String get() = name

    /** Drawn with its first cover, as a saga always is. */
    val progress: Dashboard.SeriesProgress
        get() {
            val books = entries.map { it.cover }
            val languages = books.mapNotNull { it.language }.toSet()
            return Dashboard.SeriesProgress(
                id = "wishlist-$name",
                name = name,
                isAudio = books.all { it.format == BookFormat.AUDIOBOOK },
                language = languages.singleOrNull(),
                readCount = 0,
                totalCount = 0,
                coverURL = books.firstNotNullOfOrNull { it.coverURL },
            )
        }

    /** "2 envies", under its name. */
    val countLine: String get() = if (entries.size == 1) L("1 envie") else L("%lld envies", entries.size)
}

/** One section of the "Livres" page: the books added in one month, or those one person recommended. */
data class WishlistMonth(
    val title: String,
    val entries: List<WishlistEntry>,
    /** What its covers say at their foot; null, what their way in says. */
    val rail: WishlistRail? = null,
    /** The account whose influencer page the section's title opens: a recommender met on a screenshot. Null draws a plain title. */
    val account: String? = null,
) {
    val id: String get() = title
}

/** How the "Livres" page orders the list: by the day each book came onto it, or under whoever recommended it. */
enum class WishlistOrder {
    ADDED, RECOMMENDER;

    val label: String
        get() = when (this) {
            ADDED -> L("Date d’ajout")
            RECOMMENDER -> L("Conseillé par")
        }
}

/** Every cover of the list, the latest added first. */
val Wishlist.entries: List<WishlistEntry>
    get() = (wishes.map { WishlistEntry.OfWish(it) } + awaited.map { WishlistEntry.OfEdition(it) })
        .sortedByDescending { it.addedAt ?: Instant.MIN }

/** The ways the list's books came onto it, in the menu's order. */
val Wishlist.sources: List<WishlistSource>
    get() {
        val held = entries.map { it.source }.toSet()
        return WishlistSource.entries.filter { it in held }
    }

/** The formats the list holds, in the shelves' order. */
val Wishlist.formats: List<BookFormat>
    get() {
        val held = entries.map { it.cover.format }.toSet()
        return BookFormat.entries.filter { it in held }
    }

/** The list narrowed to one way in; null keeps every one. */
fun Wishlist.narrowed(source: WishlistSource?): Wishlist {
    source ?: return this
    return Wishlist(wishes.filter { it.origin.source == source }, awaited.filter { it.source == source })
}

/** The list narrowed to what can be had now, what is announced or what is not out; null keeps it whole. */
fun Wishlist.narrowed(availability: WishlistAvailability?): Wishlist {
    availability ?: return this
    return Wishlist(
        if (availability == WishlistAvailability.AVAILABLE) wishes else emptyList(),
        awaited.filter { it.availability == availability },
    )
}

/** How many covers a rail of the page holds at most: its header opens the rest. */
const val WISHLIST_RAIL_LIMIT = 20

/** One section of the page: what the reader could have last first, what comes soonest first, what is not out the latest added first. */
fun Wishlist.rail(availability: WishlistAvailability): List<WishlistEntry> {
    val entries = narrowed(availability).entries
    val ordered = when (availability) {
        WishlistAvailability.AVAILABLE -> entries.sortedByDescending { it.hadSince ?: Instant.MIN }
        WishlistAvailability.DATED -> entries.sortedBy { it.releaseOrder }
        WishlistAvailability.UNDATED -> entries
    }
    return ordered.take(WISHLIST_RAIL_LIMIT)
}

/** "Conseillés" on the page, the latest added first. */
val Wishlist.recommendedRail: List<WishlistEntry> get() = recommended.take(WISHLIST_RAIL_LIMIT)

/** The list narrowed to one saga. */
fun Wishlist.narrowed(series: String): Wishlist =
    Wishlist(wishes.filter { it.seriesName == series }, awaited.filter { it.release.series?.name == series })

/** The books someone recommended, the latest added first. */
val Wishlist.recommended: List<WishlistEntry> get() = entries.filter { it.recommendedBy != null }

/**
 * The covers under whoever recommended them, the one recommended to last first, each the latest
 * added first; the rest last under "Sans conseil", saying what their way in says.
 */
fun Wishlist.recommenders(): List<WishlistMonth> {
    val (named, rest) = entries.partition { it.recommendedBy != null }
    val sections = named.groupBy { it.recommendedBy.orEmpty() }.map { (name, entries) ->
        WishlistMonth(name, entries, WishlistRail.Recommender, account = if (entries.any { it.postedBy != null }) name else null)
    }
    return if (rest.isEmpty()) sections else sections + WishlistMonth(L("Sans conseil"), rest)
}

/** The covers as the "Livres" page orders them. */
fun Wishlist.sections(order: WishlistOrder): List<WishlistMonth> = when (order) {
    WishlistOrder.ADDED -> months()
    WishlistOrder.RECOMMENDER -> recommenders()
}

/** The sagas on the list, alphabetical. */
val Wishlist.series: List<WishlistSeries>
    get() = entries.filter { it.seriesName != null }
        .groupBy { it.seriesName ?: "" }
        .map { WishlistSeries(it.key, it.value) }
        .sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.name })

/**
 * The covers by month added, the latest first; those with no date last. One not to be had yet keeps its place and is greyed: "Disponibles" is what leaves it out.
 */
fun Wishlist.months(): List<WishlistMonth> {
    val months = mutableListOf<WishlistMonth>()
    for (entry in entries) {
        val title = entry.addedAt?.let { added ->
            DateText.monthLongYear(DateText.local(added)).replaceFirstChar { it.titlecase(Locale.getDefault()) }
        } ?: L("Plus ancien")
        val last = months.lastOrNull()
        if (last != null && last.title == title) {
            months[months.lastIndex] = WishlistMonth(title, last.entries + entry)
        } else {
            months += WishlistMonth(title, listOf(entry))
        }
    }
    return months
}

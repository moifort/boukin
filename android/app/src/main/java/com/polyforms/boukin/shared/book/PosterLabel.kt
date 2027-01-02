package com.polyforms.boukin.shared.book

import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.DateText
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SystemTint
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/** What a poster cover says under it, and how it is drawn: dimmed, greyed, bookmarked. */
data class PosterLabel(
    val caption: String,
    val marksReading: Boolean = false,
    val rating: Double? = null,
    /**
     * A white heart drawn in place of the stars: the book is a favourite. Five stars given without
     * a heart stay five stars.
     */
    val isFavorite: Boolean = false,
    val dimming: Double = 0.12,
    val isGreyed: Boolean = false,
    /** An outlined word in the top corner in place of "Audio": the language of a work not held. */
    val cornerTag: String? = null,
    /**
     * A release's day, `YYYY-MM-DD` or looser: a small calendar leaf in the top corner in place of the
     * tags, the line then free for who announces it or whom it is announced for.
     */
    val releaseDate: String? = null,
    /** What TalkBack says after the line that the cover's look says without words: "Indisponible" for a greyed edition of the wishlist. */
    val spokenState: String? = null,
    /** How many lines the caption may take: a discovery's reason is a whole title, on two. */
    val captionLines: Int = 1,
) {
    /** The rail a cover is drawn in. */
    enum class Context { RECENT, PILE, READ, LOVED_BY_YEAR }

    /** How long ago, cut as the labels say it. */
    sealed interface Span {
        data object Today : Span
        data object Yesterday : Span
        data class Days(val n: Int) : Span
        data class Weeks(val n: Int) : Span
        data class Months(val n: Int) : Span
        data class Years(val n: Int) : Span

        companion object {
            fun of(date: Instant, now: Instant): Span {
                val start = date.atZone(ZoneId.systemDefault()).toLocalDate()
                val end = now.atZone(ZoneId.systemDefault()).toLocalDate()
                val days = maxOf(0L, ChronoUnit.DAYS.between(start, end)).toInt()
                val months = ChronoUnit.MONTHS.between(start, end).toInt()
                val years = ChronoUnit.YEARS.between(start, end).toInt()
                return when {
                    days == 0 -> Today
                    days == 1 -> Yesterday
                    days < 14 -> Days(days)
                    months < 1 && years < 1 -> Weeks(days / 7)
                    years > 0 -> Years(years)
                    else -> Months(maxOf(1, months))
                }
            }
        }
    }

    companion object {
        const val SET_ASIDE_DIMMING = 0.5

        fun of(book: Book, context: Context, now: Instant = Instant.now()): PosterLabel {
            val since = book.shelvedAt ?: book.statusChangedAt
            return when (context) {
                Context.PILE -> PosterLabel(since?.let { waited(it, now) } ?: "")
                Context.LOVED_BY_YEAR ->
                    if (since != null && book.status == ReadingStatus.READ) {
                        PosterLabel(monthRead(since))
                    } else {
                        PosterLabel(book.authorLine)
                    }
                Context.READ -> readLabel(book, now)
                Context.RECENT -> movedLabel(book, since, now)
            }
        }

        private fun movedLabel(book: Book, since: Instant?, now: Instant): PosterLabel = when (book.status) {
            ReadingStatus.TO_READ ->
                if (since == null) PosterLabel(L("Ajouté")) else PosterLabel(added(since, now))
            ReadingStatus.READING -> {
                val progress = book.progressUnderWay
                // "depuis…" counts from the day the book was opened, not from its last page:
                // `shelvedAt` moves with every page turned.
                val opened = book.startedAt ?: since
                when {
                    progress != null -> PosterLabel("$progress%", marksReading = true)
                    opened == null -> PosterLabel(L("Commencé"), marksReading = true)
                    else -> PosterLabel(open(opened, now), marksReading = true)
                }
            }
            ReadingStatus.READ -> readLabel(book, now)
            ReadingStatus.DROPPED -> PosterLabel(L("Abandonné"), dimming = SET_ASIDE_DIMMING, isGreyed = true)
        }

        private fun readLabel(book: Book, now: Instant): PosterLabel {
            if (book.favorite) return PosterLabel(L("Coup de cœur"), rating = 5.0, isFavorite = true)
            book.shownRating?.let { return PosterLabel(stars(it), rating = it) }
            val date = book.shelvedAt ?: return PosterLabel(L("Lu"))
            val day = DateText.local(date)
            val today = DateText.local(now)
            if (day == today) return PosterLabel(L("Lu aujourd'hui"))
            if (day == today.minusDays(1)) return PosterLabel(L("Lu hier"))
            return PosterLabel(L("Lu le %@", DateText.dayMonthShort(day)))
        }

        fun stars(rating: Double): String {
            val whole = rating.toInt()
            val half = rating - whole >= 0.5
            return "★".repeat(whole.coerceIn(0, 5)) + if (half) "½" else ""
        }

        fun waited(date: Instant, now: Instant): String = when (val span = Span.of(date, now)) {
            Span.Today -> L("Aujourd'hui")
            Span.Yesterday -> L("Hier")
            is Span.Days -> L("%lld jours", span.n)
            is Span.Weeks -> L("%lld sem.", span.n)
            is Span.Months -> L("%lld mois", span.n)
            is Span.Years -> if (span.n == 1) L("1 an") else L("%lld ans", span.n)
        }

        fun added(date: Instant, now: Instant): String = when (val span = Span.of(date, now)) {
            Span.Today -> L("Aujourd'hui")
            Span.Yesterday -> L("Ajouté hier")
            is Span.Days -> L("Il y a %lldj", span.n)
            is Span.Weeks -> L("Il y a %lld sem.", span.n)
            is Span.Months -> L("Il y a %lld mois", span.n)
            is Span.Years -> if (span.n == 1) L("Il y a 1 an") else L("Il y a %lld ans", span.n)
        }

        /** How long ago something happened, said bare: "Aujourd'hui", "Hier", "Il y a 3j", "Il y a 2 sem.". */
        fun since(date: Instant, now: Instant): String = when (Span.of(date, now)) {
            Span.Today -> L("Aujourd'hui")
            Span.Yesterday -> L("Hier")
            else -> added(date, now)
        }

        fun open(date: Instant, now: Instant): String = when (val span = Span.of(date, now)) {
            Span.Today -> L("Commencé")
            Span.Yesterday -> L("depuis hier")
            is Span.Days -> L("depuis %lldj", span.n)
            is Span.Weeks -> L("depuis %lld sem.", span.n)
            is Span.Months -> L("depuis %lld mois", span.n)
            is Span.Years -> if (span.n == 1) L("depuis 1 an") else L("depuis %lld ans", span.n)
        }

        /**
         * Since when a friend has been reading a book, spelled out for a hero: "Depuis 10 min",
         * "Depuis 3 h", "Depuis hier", "Depuis 5 jours", "Depuis 1 semaine", "Depuis 2 mois",
         * "Depuis 1 an".
         */
        fun readingFor(date: Instant, now: Instant, zone: ZoneId = ZoneId.systemDefault()): String {
            val minutes = maxOf(0L, ChronoUnit.MINUTES.between(date, now))
            if (minutes < 60) return L("Depuis %lld min", maxOf(1L, minutes))
            val start = date.atZone(zone).toLocalDate()
            val end = now.atZone(zone).toLocalDate()
            if (start == end) return L("Depuis %lld h", minutes / 60)
            val days = ChronoUnit.DAYS.between(start, end)
            val months = ChronoUnit.MONTHS.between(start, end)
            val years = ChronoUnit.YEARS.between(start, end)
            val weeks = days / 7
            return when {
                days <= 1L -> L("Depuis hier")
                days < 7 -> L("Depuis %lld jours", days)
                years > 0 -> if (years == 1L) L("Depuis 1 an") else L("Depuis %lld ans", years)
                months > 0 -> L("Depuis %lld mois", months)
                else -> if (weeks == 1L) L("Depuis 1 semaine") else L("Depuis %lld semaines", weeks)
            }
        }

        fun toReadSince(date: Instant, now: Instant): String = when (val span = Span.of(date, now)) {
            Span.Today -> L("ajouté aujourd'hui")
            Span.Yesterday -> L("à lire depuis hier")
            is Span.Days -> L("à lire depuis %lldj", span.n)
            is Span.Weeks -> L("à lire depuis %lld sem.", span.n)
            is Span.Months -> L("à lire depuis %lld mois", span.n)
            is Span.Years -> if (span.n == 1) L("à lire depuis 1 an") else L("à lire depuis %lld ans", span.n)
        }

        /** The month a book was read, abbreviated, with its year: "Janv. 2025". */
        fun monthRead(date: Instant): String =
            DateText.monthShortYear(DateText.local(date)).replaceFirstChar { it.uppercase() }

        fun readOn(date: Instant, now: Instant): String {
            if (Span.of(date, now) is Span.Years) return L("lu en %@", DateText.local(date).year.toString())
            return L("lu le %@", DateText.dayMonthShort(DateText.local(date)))
        }
    }
}

/** Where the reader stands with a book, as its hero says it: "à lire depuis 3 sem.". */
fun BookState.Companion.reading(book: Book, now: Instant = Instant.now()): BookState {
    val tint = when (book.status) {
        ReadingStatus.TO_READ -> SystemTint.ORANGE
        ReadingStatus.READING -> SystemTint.BLUE
        ReadingStatus.READ -> SystemTint.GREEN
        ReadingStatus.DROPPED -> SystemTint.RED
    }
    val plain = BookState(book.status.label.lowercase(), tint)
    return when (book.status) {
        ReadingStatus.TO_READ -> {
            if (book.forthcoming) return forthcoming
            val added = book.addedAt ?: return plain
            BookState(PosterLabel.toReadSince(added, now), tint)
        }
        ReadingStatus.READING -> {
            val started = book.startedAt ?: return plain
            val opened = if (DateText.local(started) == LocalDate.now()) L("commencé aujourd'hui") else PosterLabel.open(started, now)
            BookState(opened, tint)
        }
        ReadingStatus.READ -> {
            val finished = book.finishedAt ?: return plain
            BookState(PosterLabel.readOn(finished, now), tint)
        }
        ReadingStatus.DROPPED -> plain
    }
}

/** An author or a narrator a line opens. */
data class PersonDestination(val key: String, val name: String)

val Book.authorDestinations: List<PersonDestination>
    get() {
        val keys = authorKeys ?: return emptyList()
        if (keys.size != authors.size) return emptyList()
        return keys.zip(authors).map { PersonDestination(it.first, it.second) }
    }

val Book.narratorDestinations: List<PersonDestination>
    get() {
        val keys = narratorKeys ?: return emptyList()
        if (keys.size != narrators.size) return emptyList()
        return keys.zip(narrators).map { PersonDestination(it.first, it.second) }
    }

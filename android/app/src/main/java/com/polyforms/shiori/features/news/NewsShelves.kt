package com.polyforms.shiori.features.news

import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.narrators.NarratorDestination
import com.polyforms.shiori.features.news.components.pages.NewsCardText
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.account.AccountAvatar
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * One cover of a Découvrir shelf: the book, the short line in its foot, and the person whose news
 * it is — a friend, an author, a narrator — in a pill on its top corner.
 */
data class NewsShelfItem(
    val card: NewsCard,
    /** "Tome 9 · 14 nov.", "12 oct.", "mars", "Annoncé", "♥ Adoré". */
    val caption: String,
    /** The friend, the author or the narrator the pill names. */
    val person: String? = null,
    val portraitURL: String? = null,
    /** The friend's move: the pill then shows their face and names them by their first name. */
    val friend: FeedEvent? = null,
    /** A friend's stars, drawn in place of the line. */
    val rating: Double? = null,
    /** Where a wish list edition out stands, "6 nov." or "Disponible". */
    val standing: String? = null,
) {
    val id: String get() = card.id

    /** The name in the pill: a friend's first name, "M. Wells" for an author. */
    val pillName: String? get() = person?.let { if (friend == null) NewsShelves.shortName(it) else it }

    val avatar: AccountAvatar? get() = friend?.avatar

    /** Where the pill leads: the Amis tab narrowed to the friend, the author's page, the narrator's. */
    val personTarget: NewsPersonTarget?
        get() {
            friend?.let { return NewsPersonTarget.Friend(it.friendId) }
            val card = card
            val release = when (card) {
                is NewsCard.Released -> when (val item = card.item) {
                    is ReleasedItem.Narrator -> return NewsPersonTarget.Narrator(NarratorDestination(item.news.narratorKey, item.news.narrator))
                    is ReleasedItem.Release -> item.release
                }
                is NewsCard.Upcoming -> card.release
                else -> return null
            }
            return when (val destination = UpcomingReleaseDestination.immediate(release)) {
                is UpcomingReleaseDestination.Author -> NewsPersonTarget.Author(destination.author)
                is UpcomingReleaseDestination.Work -> NewsPersonTarget.Author(destination.author)
                is UpcomingReleaseDestination.Recording, is UpcomingReleaseDestination.Narrator ->
                    UpcomingReleaseDestination.narrator(release)?.let { NewsPersonTarget.Narrator(it) }
                else -> null
            }
        }

    /**
     * A large card's word on the foot of its cover: what happened, without the day the date leaf
     * says — "♥ Adoré", "Tome 9", "Disponible", "Annoncé", "À paraître".
     */
    val word: String
        get() {
            standing?.let { return it }
            return when (val card = card) {
                is NewsCard.Released -> when (val item = card.item) {
                    is ReleasedItem.Release -> if (item.release.source == ReleaseSource.SAGA && item.release.volume != null) L("Tome %lld", item.release.volume) else L("Disponible")
                    is ReleasedItem.Narrator -> L("Disponible")
                }
                is NewsCard.Upcoming -> when (card.release.source) {
                    ReleaseSource.SAGA -> card.release.volume?.let { L("Tome %lld", it) } ?: L("Annoncé")
                    ReleaseSource.AWAITED -> if (card.release.date == null) L("En vue") else L("À paraître")
                    ReleaseSource.AUTHOR, ReleaseSource.NARRATOR -> L("Annoncé")
                }
                is NewsCard.Friend, is NewsCard.Discovery, is NewsCard.Award -> caption
            }
        }

    /**
     * The card's day, as `YYYY-MM-DD` — or `YYYY-MM`, `YYYY` for what is announced that loosely:
     * the date leaf in the corner. Null for the prizes, the month's discovery and what has no date.
     */
    val day: String?
        get() {
            if (standing != null) return null
            return when (val card = card) {
                is NewsCard.Released -> card.item.day.toString()
                is NewsCard.Upcoming -> card.release.date
                is NewsCard.Friend -> card.move.lead.at.atZone(ZoneId.systemDefault()).toLocalDate().toString()
                is NewsCard.Discovery, is NewsCard.Award -> null
            }
        }

    /** Who announces a release to come, beside a large card's tags; null for one out. */
    val announcer: String? get() = if (standing != null) null else (card as? NewsCard.Upcoming)?.release?.announcer

    /** An edition the reader awaits already: its card says it is in the wish list. */
    val isAwaited: Boolean get() = (card as? NewsCard.Upcoming)?.release?.source == ReleaseSource.AWAITED
}

/** The person a Découvrir card names, as its pill opens them. */
sealed interface NewsPersonTarget {
    /** The Amis tab, showing that friend alone. */
    data class Friend(val friendId: String) : NewsPersonTarget
    data class Author(val author: AuthorDestination) : NewsPersonTarget
    data class Narrator(val narrator: NarratorDestination) : NewsPersonTarget
}

/**
 * The shelves under Découvrir's agenda, each a rail of what one of the reader's follows brought:
 * what each friend did last, what the friends liked, the followed series, the favourite authors
 * and narrators, the wish list. Pure: built from the same loads as the agenda.
 */
data class NewsShelves(
    /** Each friend's latest move, however old, the most recent friend first. */
    val activity: List<NewsShelfItem>,
    /**
     * What the friends hearted or gave four stars or more and the reader does not hold, in the
     * server's order: "♥ Adoré" or their stars in the foot.
     */
    val liked: List<NewsShelfItem>,
    /** One card per followed series: its volume out lately, else its next. */
    val series: List<NewsShelfItem>,
    /**
     * The new books of the authors the reader hearted, out or announced, whatever brought them in —
     * their saga, their watch, an edition awaited.
     */
    val authors: List<NewsShelfItem>,
    /** The new recordings of the narrators the reader follows. */
    val narrators: List<NewsShelfItem>,
    /** The editions the reader awaits, in the server's order. */
    val wishes: List<NewsShelfItem>,
    val upcoming: List<NewsShelfItem> = emptyList(),
) {
    /**
     * The friend everything in `liked` comes from, when it is one alone: the rail's title then
     * speaks of them in the singular, as the Amis tab's.
     */
    val soleLiker: String?
        get() {
            val friend = liked.firstOrNull()?.friend?.takeIf { it.friendName.isNotEmpty() } ?: return null
            return friend.friendName.takeIf { liked.all { it.friend?.friendId == friend.friendId } }
        }

    companion object {
        /** How many covers a shelf shows at most. */
        const val LIMIT = 10

        val empty = NewsShelves(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList())

        /**
         * @param released what came out lately, newest first.
         * @param moves the friends' moves, newest first.
         * @param upcoming everything announced, dated or not.
         * @param wishlist the editions awaited the wish list rail shows, in the server's order.
         * @param liked what the friends liked, in the server's order.
         */
        fun of(released: List<ReleasedItem>, moves: List<FriendMove>, upcoming: List<UpcomingRelease>, wishlist: List<UpcomingRelease> = emptyList(), today: LocalDate, liked: List<FeedEvent> = emptyList()): NewsShelves {
            // A recommendation is told to the reader alone, at the head of the page and in the agenda: never as a friend's activity.
            val sorted = moves.filter { it.lead.kind != FeedEventKind.RECOMMENDED }.sortedByDescending { it.lead.at }
            val seenFriends = mutableSetOf<String>()
            val activity = sorted.filter { seenFriends.add(it.lead.friendId) }.take(LIMIT).map(::friendItem)
            val likedItems = liked.take(LIMIT).map { friendItem(FriendMove(it, emptyList())) }
            val out = released.sortedByDescending { it.day }
            // What is still to come, soonest first: a month or a year alone may still be ahead.
            val ahead = upcoming.filter { release -> NewsAgenda.exactDay(release.date)?.let { it > today } ?: true }
                .sortedBy { it.date ?: "9999" }
            fun outRelease(source: ReleaseSource) = out.mapNotNull { (it as? ReleasedItem.Release)?.takeIf { r -> r.release.source == source } }
            fun aheadRelease(source: ReleaseSource) = ahead.filter { it.source == source }

            // Series: one card each, the volume out lately before the next to come.
            val seenSeries = mutableSetOf<String>()
            val seriesItems = mutableListOf<NewsShelfItem>()
            for (item in outRelease(ReleaseSource.SAGA)) {
                if (seenSeries.add(item.release.seriesName ?: item.release.id)) {
                    seriesItems += NewsShelfItem(NewsCard.Released(item), volumeTag(item.release, L("disponible")))
                }
            }
            for (release in aheadRelease(ReleaseSource.SAGA)) {
                if (seenSeries.add(release.seriesName ?: release.id)) {
                    seriesItems += NewsShelfItem(NewsCard.Upcoming(release), volumeTag(release, release.date?.let(::shortDate) ?: L("annoncé")))
                }
            }

            // Favourite authors: what they brought out lately, then what they announced, the dated
            // soonest first and the undated last — every release the server says is a hearted
            // author's, a volume of a followed saga or an edition awaited included. A recording
            // found for a narrator is the narrators' rail's.
            fun favourite(release: UpcomingRelease) = release.isFavoriteAuthor && release.source != ReleaseSource.NARRATOR
            val authorItems = out.mapNotNull { it as? ReleasedItem.Release }.filter { favourite(it.release) }.map {
                NewsShelfItem(NewsCard.Released(it), outCaption(it.day), it.release.author?.name ?: it.release.authors.firstOrNull(), it.release.author?.portraitURL)
            } + ahead.filter(::favourite).map {
                NewsShelfItem(NewsCard.Upcoming(it), announcedCaption(it.date), it.author?.name ?: it.authors.firstOrNull(), it.author?.portraitURL)
            }

            // Narrators: their recordings out lately, then the ones announced.
            val narratorItems = mutableListOf<NewsShelfItem>()
            for (item in out) {
                when (item) {
                    is ReleasedItem.Narrator -> narratorItems += NewsShelfItem(NewsCard.Released(item), outCaption(item.day), item.news.narrator)
                    is ReleasedItem.Release -> if (item.release.source == ReleaseSource.NARRATOR) {
                        narratorItems += NewsShelfItem(NewsCard.Released(item), outCaption(item.day), item.release.narrator)
                    }
                }
            }
            narratorItems += aheadRelease(ReleaseSource.NARRATOR).map { NewsShelfItem(NewsCard.Upcoming(it), announcedCaption(it.date), it.narrator) }

            // The wish list, as the server orders it.
            val wishes = wishlist.take(LIMIT).map { release ->
                val (caption, isOut) = wishCaption(release, today)
                NewsShelfItem(NewsCard.Upcoming(release), caption, standing = if (isOut) caption else null)
            }
            val seenComing = mutableSetOf<String>()
            val coming = ahead.filter { it.source != ReleaseSource.NARRATOR }
                .filter { it.source != ReleaseSource.SAGA || seenComing.add(it.seriesName ?: it.id) }
                .take(LIMIT).map { release ->
                    // The day is on the cover, who announces it in its foot; what has no day says "Annoncé" there.
                    NewsShelfItem(NewsCard.Upcoming(release), if (release.date == null) L("Annoncé") else release.announcer ?: "")
                }
            return NewsShelves(activity, likedItems, seriesItems.take(LIMIT), authorItems.take(LIMIT), narratorItems.take(LIMIT), wishes, coming)
        }

        /** "Tome 9 · 14 nov.", or the state alone outside a numbered series. */
        fun volumeTag(release: UpcomingRelease, state: String): String =
            release.volume?.let { L("Tome %lld · %@", it, state) } ?: state.replaceFirstChar { it.titlecase(Locale.getDefault()) }

        /**
         * A wish list edition's foot, and whether it is out: its date while to come, "6
         * nov." when out within the rail's thirty days, "Disponible" when it was out already.
         */
        fun wishCaption(release: UpcomingRelease, today: LocalDate): Pair<String, Boolean> {
            val available = L("Disponible") to true
            val date = release.date ?: return available
            val parts = date.split("-").mapNotNull { it.toIntOrNull() }
            val first = if (parts.size > 1) runCatching { LocalDate.of(parts[0], parts[1], parts.getOrElse(2) { 1 }) }.getOrNull() else null
            first ?: return shortDate(date) to false
            val end = if (parts.size > 2) first else first.plusMonths(1)
            if (end > today) return shortDate(date) to false
            val since = today.minusDays(NewsFeedLayout.RELEASED_DAYS)
            return if (first >= since) outCaption(first) to true else available
        }

        /** "12 oct.": the day alone says it came out. */
        fun outCaption(day: LocalDate): String = dayMonth(day)

        /**
         * A friend's move as a cover: their face and first name in the pill. A finished book's stars
         * are drawn in place of the line, which then only names them for TalkBack.
         */
        fun friendItem(move: FriendMove): NewsShelfItem {
            val event = move.lead
            val stars = if (event.kind == FeedEventKind.FINISHED) event.rating?.takeIf { it > 0 } else null
            return NewsShelfItem(NewsCard.Friend(move), stars?.let { PosterLabel.stars(it) } ?: action(event), event.friendName, friend = event, rating = stars)
        }

        /** What a friend did, in the cover's foot: "♥ Adoré", "Commencé", "Terminé". */
        fun action(event: FeedEvent): String = when (event.kind) {
            FeedEventKind.LOVED -> "♥︎ " + L("Adoré")
            FeedEventKind.STARTED -> L("Commencé")
            FeedEventKind.FINISHED -> L("Terminé")
            FeedEventKind.RECOMMENDED -> L("Conseillé")
        }

        /** Any card of the page as a cover of a rail: the agenda's day and the headlines. */
        fun item(card: NewsCard): NewsShelfItem = when (card) {
            is NewsCard.Friend -> friendItem(card.move)
            is NewsCard.Released -> when (val item = card.item) {
                is ReleasedItem.Release -> {
                    val release = item.release
                    when (release.source) {
                        ReleaseSource.SAGA -> NewsShelfItem(card, release.volume?.let { L("Tome %lld", it) } ?: L("Disponible"))
                        ReleaseSource.AWAITED -> NewsShelfItem(card, volumeTag(release, L("disponible")))
                        ReleaseSource.AUTHOR -> NewsShelfItem(card, outCaption(item.day), release.author?.name ?: release.authors.firstOrNull(), release.author?.portraitURL)
                        ReleaseSource.NARRATOR -> NewsShelfItem(card, outCaption(item.day), release.narrator)
                    }
                }
                is ReleasedItem.Narrator -> NewsShelfItem(card, outCaption(item.day), item.news.narrator)
            }
            is NewsCard.Upcoming -> {
                val release = card.release
                when (release.source) {
                    ReleaseSource.SAGA, ReleaseSource.AWAITED -> NewsShelfItem(card, volumeTag(release, release.date?.let(::shortDate) ?: L("annoncé")))
                    ReleaseSource.AUTHOR -> NewsShelfItem(card, announcedCaption(release.date), release.author?.name ?: release.authors.firstOrNull(), release.author?.portraitURL)
                    ReleaseSource.NARRATOR -> NewsShelfItem(card, announcedCaption(release.date), release.narrator)
                }
            }
            is NewsCard.Discovery, is NewsCard.Award -> NewsShelfItem(card, NewsCardText.label(card, long = false))
        }

        /** "14 nov.", "janvier", "2027": the date alone says it is to come; "Annoncé" when no date is known. */
        fun announcedCaption(date: String?): String = date?.let(::shortDate) ?: L("Annoncé")

        /** The caption rule of every cover, `ReleaseDateText.short`: "14 nov.", "mars", "janv. 2028", "2027". */
        fun shortDate(date: String): String = com.polyforms.shiori.shared.ReleaseDateText.short(date)

        /** "14 nov." */
        fun dayMonth(day: LocalDate): String = day.format(DateTimeFormatter.ofPattern("d MMM", Locale.getDefault()))

        /** "Martha Wells" → "M. Wells", so the name holds in the pill; a single name stays whole. */
        fun shortName(name: String?): String {
            name ?: return ""
            val words = name.split(" ").filter { it.isNotEmpty() }
            if (words.size < 2) return name
            // The surname keeps its particles: "Ursula K. Le Guin" is "U. Le Guin".
            return "${words.first().first()}. ${com.polyforms.shiori.features.library.PileSection.surname(name)}"
        }
    }
}

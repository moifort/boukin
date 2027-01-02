package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.LiteraryAward
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.DateText
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReleaseDateText
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** How the wishlist files and labels an edition awaited: by the page it was awaited from, under its day, greyed when it cannot be had yet. */
class WishlistShelvesTest {
    private fun edition(
        id: String,
        state: AwaitedState,
        date: String? = null,
        bookId: String? = "book",
        awaitedAt: Instant? = Instant.ofEpochSecond(1_000),
        recommendedBy: String? = null,
        seenAt: Instant? = null,
        availableSince: Instant? = null,
    ) = AwaitedEdition(
        id, ReleaseFormat.AUDIOBOOK, state, id, id, BookLanguage.EN, listOf("Author"), date, null, null, awaitedAt, bookId, "me",
    ).copy(recommendedBy = recommendedBy, seenAt = seenAt, availableSince = availableSince)

    @Test
    fun `an edition is filed under the page it was awaited from`() {
        assertEquals(WishlistSource.LIBRARY, edition("own", AwaitedState.UNANNOUNCED).source)
        assertEquals(WishlistSource.FRIEND, edition("friend", AwaitedState.UNANNOUNCED, recommendedBy = "Sophie").source)
        assertEquals(WishlistSource.SCAN, edition("scan", AwaitedState.UNANNOUNCED, bookId = null).source)
        // Awaited from the reader's own shelf, whoever they say recommended it.
        val advised = edition("own", AwaitedState.UNANNOUNCED, recommendedBy = "Marie").copy(recommendation = BookRecommendation("Marie"))
        assertEquals(WishlistSource.LIBRARY, advised.source)
    }

    @Test
    fun `a dated edition stays bright under its day`() {
        val dated = edition("dated", AwaitedState.ANNOUNCED, date = "2099-02-12")
        assertFalse(dated.isUnavailable)
        assertEquals(ReleaseDateText.short("2099-02-12"), dated.wishlistCaption)
    }

    @Test
    fun `an edition with no day is unavailable`() {
        val unannounced = edition("none", AwaitedState.UNANNOUNCED)
        assertTrue(unannounced.isUnavailable)
        assertEquals(L("Indisponible"), unannounced.wishlistCaption)
        assertTrue(edition("undated", AwaitedState.ANNOUNCED).isUnavailable)
    }

    @Test
    fun `an edition out is a wish like any other`() {
        val out = edition("out", AwaitedState.AVAILABLE, date = "2026-12-04")
        assertFalse(out.isUnavailable)
        assertNull(out.wishlistCaption)
        val fromFriend = edition("friend", AwaitedState.AVAILABLE, date = "2026-12-04", recommendedBy = "Marie Curie")
        assertEquals(WishlistFoot("Marie"), WishlistEntry.OfEdition(fromFriend).foot(WishlistRail.Source(WishlistSource.FRIEND)))
        assertEquals(WishlistFoot(day), WishlistEntry.OfEdition(out).foot(WishlistRail.Source(WishlistSource.LIBRARY)))
    }

    private val day = DateText.dayMonthShort(DateText.local(Instant.ofEpochSecond(1_000)))

    private fun wish(origin: Wish.Origin, label: String? = null, genre: BookGenre? = null, wishedAt: Instant = Instant.ofEpochSecond(1_000)) =
        WishlistEntry.OfWish(
            Wish("w", "Dune", listOf("Frank Herbert"), BookFormat.BOOK, null, null, null, null, null, origin, label, null, wishedAt, genre = genre),
        )

    @Test
    fun `recently added says how long ago`() {
        val now = Instant.ofEpochSecond(1_000_000)
        assertEquals(L("Il y a %lldj", 6), wish(Wish.Origin.DISCOVERY, wishedAt = now.minusSeconds(6 * 86_400)).foot(WishlistRail.Availability(WishlistAvailability.UNDATED), now).text)
        assertEquals(L("Aujourd'hui"), wish(Wish.Origin.DISCOVERY, wishedAt = now).foot(WishlistRail.Availability(WishlistAvailability.UNDATED), now).text)
    }

    @Test
    fun `each rail says what its header leaves out`() {
        assertEquals("Marie-Christine", wish(Wish.Origin.FRIEND, "Marie-Christine Dupont").foot(WishlistRail.Source(WishlistSource.FRIEND)).text)
        assertEquals("Hugo 2022", wish(Wish.Origin.AWARD, "Hugo 2022").foot(WishlistRail.Source(WishlistSource.AWARD)).text)
        // Wished before the year was kept: the award's name, short.
        assertEquals("Hugo", wish(Wish.Origin.AWARD, LiteraryAward.HUGO.displayName).foot(WishlistRail.Source(WishlistSource.AWARD)).text)
        assertEquals("F. Herbert", wish(Wish.Origin.AUTHOR).foot(WishlistRail.Source(WishlistSource.AUTHOR)).text)
        for (source in listOf(WishlistSource.LIBRARY, WishlistSource.DISCOVERY, WishlistSource.SCAN, WishlistSource.GOODREADS)) {
            assertEquals(BookGenre.SCIENCE_FICTION.shortLabel, wish(Wish.Origin.SCAN, genre = BookGenre.SCIENCE_FICTION).foot(WishlistRail.Source(source)).text)
        }
        assertEquals(day, wish(Wish.Origin.SCAN).foot(WishlistRail.Source(WishlistSource.SCAN)).text)
        assertEquals("U. Le Guin", com.polyforms.boukin.features.news.NewsShelves.shortName("Ursula K. Le Guin"))
    }

    @Test
    fun `an announced edition says its release day in every rail`() {
        val dated = WishlistEntry.OfEdition(edition("dated", AwaitedState.ANNOUNCED, date = "2099-02-12", recommendedBy = "Léa"))
        val release = WishlistFoot(ReleaseDateText.short("2099-02-12"))
        assertEquals(release, dated.foot(WishlistRail.Availability(WishlistAvailability.DATED)))
        assertEquals(release, dated.foot(WishlistRail.Source(WishlistSource.FRIEND)))
        assertEquals(release, dated.mosaicFoot)
    }

    @Test
    fun `an edition not to be had says what its rail says`() {
        val greyed = WishlistEntry.OfEdition(edition("none", AwaitedState.UNANNOUNCED, recommendedBy = "Léa Martin"))
        assertEquals(WishlistFoot("Léa"), greyed.foot(WishlistRail.Source(WishlistSource.FRIEND)))
        assertEquals(WishlistFoot("Léa"), greyed.mosaicFoot)
    }

    @Test
    fun `the home's rail says where a book came from, never its genre, or an edition's day`() {
        assertEquals("Camille", wish(Wish.Origin.FRIEND, "Camille").homeFoot)
        assertEquals(WishlistSource.DISCOVERY.caption(), wish(Wish.Origin.DISCOVERY, genre = BookGenre.SCIENCE_FICTION).homeFoot)
        assertEquals(WishlistSource.LIBRARY.caption(), WishlistEntry.OfEdition(edition("mine", AwaitedState.UNANNOUNCED)).homeFoot)
        assertEquals("Camille", WishlistEntry.OfEdition(edition("friend", AwaitedState.UNANNOUNCED, recommendedBy = "Camille")).homeFoot)
        val dated = WishlistEntry.OfEdition(edition("dated", AwaitedState.ANNOUNCED, date = "2099-02-12", recommendedBy = "Camille"))
        assertEquals(ReleaseDateText.short("2099-02-12"), dated.homeFoot)
    }

    @Test
    fun `the mosaic never leaves a foot empty`() {
        assertEquals(day, wish(Wish.Origin.DISCOVERY).mosaicFoot.text)
        assertEquals(day, wish(Wish.Origin.FRIEND).mosaicFoot.text)
        assertEquals(day, WishlistEntry.OfEdition(edition("awarded", AwaitedState.UNANNOUNCED).copy(origin = Wish.Origin.AWARD)).mosaicFoot.text)
        assertEquals("Author", WishlistEntry.OfEdition(edition("author", AwaitedState.UNANNOUNCED).copy(origin = Wish.Origin.AUTHOR)).mosaicFoot.text)
    }

    @Test
    fun `a rail and its books list everything, latest first`() {
        val list = Wishlist(
            wishes = listOf((wish(Wish.Origin.FRIEND, "Léa Martin") as WishlistEntry.OfWish).wish),
            awaited = listOf(
                edition("none-new", AwaitedState.UNANNOUNCED, awaitedAt = Instant.ofEpochSecond(5_000), recommendedBy = "Léa"),
                edition("dated", AwaitedState.ANNOUNCED, date = "2099-02-12", awaitedAt = Instant.ofEpochSecond(4_000), recommendedBy = "Léa"),
                edition("out", AwaitedState.AVAILABLE, awaitedAt = Instant.ofEpochSecond(3_000), recommendedBy = "Léa"),
                edition("none-old", AwaitedState.UNANNOUNCED, awaitedAt = Instant.ofEpochSecond(2_000), recommendedBy = "Léa"),
            ),
        )
        val rail = list.narrowed(WishlistSource.FRIEND).entries
        // What is not to be had yet keeps its place: the latest added first.
        assertEquals(listOf("awaited-none-new", "awaited-dated", "awaited-out", "awaited-none-old", "wish-w"), rail.map { it.cover.id })
        // "Livres", opened from that rail, lists them in the same order.
        assertEquals(rail, list.narrowed(WishlistSource.FRIEND).months().flatMap { it.entries })
    }

    @Test
    fun `recommenders group the list, the latest recommended first, the rest last`() {
        fun at(seconds: Long) = Instant.ofEpochSecond(seconds)
        val scanned = Wish(
            "scanned", "Piranesi", listOf("Susanna Clarke"), BookFormat.BOOK, null, null, null, null, null,
            Wish.Origin.SCAN, "@lecturesdelea", null, at(6_000), genre = BookGenre.FANTASY,
        )
        val list = Wishlist(
            wishes = listOf(scanned, wished("discovered", at(5_000))),
            awaited = listOf(
                edition("lea-new", AwaitedState.AVAILABLE, awaitedAt = at(4_000), recommendedBy = "Léa"),
                edition("tok-old", AwaitedState.AVAILABLE, awaitedAt = at(3_000), recommendedBy = "@lecturesdelea"),
                edition("lea-old", AwaitedState.AVAILABLE, awaitedAt = at(2_000), recommendedBy = "Léa"),
                edition("blank", AwaitedState.AVAILABLE, awaitedAt = at(1_000), recommendedBy = " "),
            ),
        )
        val sections = list.recommenders()
        assertEquals(listOf("@lecturesdelea", "Léa", L("Sans conseil")), sections.map { it.title })
        assertEquals(
            listOf(listOf("wish-scanned", "edition-tok-old"), listOf("edition-lea-new", "edition-lea-old"), listOf("wish-discovered", "edition-blank")),
            sections.map { section -> section.entries.map { it.id } },
        )
        // Under a recommender the foot says the genre; the rest keeps its rail's word.
        assertEquals(BookGenre.FANTASY.shortLabel, sections[0].entries[0].foot(sections[0].rail!!).text)
        assertNull(sections[2].rail)
        // "Conseillés": those someone recommended, a handle whole, a friend by first name.
        assertEquals(listOf("wish-scanned", "edition-lea-new", "edition-tok-old", "edition-lea-old"), list.recommended.map { it.id })
        assertEquals("Léa", recommenderLabel("Léa Martin"))
        assertEquals("@lecturesdelea", recommenderLabel("@lecturesdelea"))
    }

    @Test
    fun `an edition awaited from a scan opens its account, a friend's does not`() {
        val scanned = edition("scan", AwaitedState.UNANNOUNCED, bookId = null, recommendedBy = "@lecturesdelea").copy(origin = Wish.Origin.SCAN)
        val friend = edition("friend", AwaitedState.UNANNOUNCED, recommendedBy = "Léa").copy(origin = Wish.Origin.FRIEND)
        assertEquals(listOf("@lecturesdelea"), Wishlist(awaited = listOf(scanned)).recommenders().map { it.account })
        assertEquals(listOf(null), Wishlist(awaited = listOf(friend)).recommenders().map { it.account })
    }

    @Test
    fun `the available filter keeps only what can be had now`() {
        val list = Wishlist(awaited = listOf(
            edition("none", AwaitedState.UNANNOUNCED),
            edition("dated", AwaitedState.ANNOUNCED, date = "2099-02-12"),
            edition("out", AwaitedState.AVAILABLE),
        ))
        assertEquals(listOf("out"), list.narrowed(WishlistAvailability.AVAILABLE).awaited.map { it.id })
        assertTrue(list.narrowed(WishlistAvailability.AVAILABLE).entries.all { it.availability == WishlistAvailability.AVAILABLE })
        assertEquals(list, list.narrowed(availability = null))
    }

    @Test
    fun `every source is worded for one book`() {
        val words = mapOf(
            WishlistSource.LIBRARY to L("Bibliothèque"),
            WishlistSource.FRIEND to L("Un ami"),
            WishlistSource.DISCOVERY to L("Découverte"),
            WishlistSource.AWARD to L("Primé"),
            WishlistSource.AUTHOR to L("Auteur"),
            WishlistSource.SCAN to L("Scanné"),
            WishlistSource.GOODREADS to "Goodreads",
        )
        WishlistSource.entries.forEach { assertEquals(words[it], it.caption()) }
        assertEquals("Prix Hugo", WishlistSource.AWARD.caption(award = "Prix Hugo"))
    }

    @Test
    fun `an edition stays at the day it was awaited`() {
        assertEquals(Instant.ofEpochSecond(1_000), edition("seen", AwaitedState.ANNOUNCED, seenAt = Instant.ofEpochSecond(5_000)).addedAt)
        assertEquals(Instant.ofEpochSecond(1_000), edition("never", AwaitedState.UNANNOUNCED).addedAt)
    }

    private fun wished(id: String, at: Instant) = Wish(
        id, id, listOf("Author"), BookFormat.BOOK, null, null, null, null, null, Wish.Origin.DISCOVERY, null, null, at,
    )

    @Test
    fun `recently added keeps an edition already out`() {
        val now = Instant.ofEpochSecond(10_000)
        val list = Wishlist(awaited = listOf(
            edition("waiting", AwaitedState.UNANNOUNCED, awaitedAt = now.minusSeconds(1)),
            edition("out", AwaitedState.AVAILABLE, awaitedAt = now, availableSince = now),
        ))
        assertEquals(listOf("edition-out", "edition-waiting"), list.recentlyAdded.map { it.id })
    }

    @Test
    fun `recently added reaches back as far as the list goes`() {
        val now = Instant.ofEpochSecond(10_000_000)
        val list = Wishlist(wishes = listOf(wished("old", now.minusSeconds(40 * 86_400L))))
        assertEquals(listOf("wish-old"), list.recentlyAdded.map { it.id })
    }

    @Test
    fun `recently added keeps the ten latest newest first`() {
        val wishes = (0 until 6).map { wished("w$it", Instant.ofEpochSecond(it * 2 * 1_000L)) }
        val editions = (0 until 6).map { edition("e$it", AwaitedState.ANNOUNCED, awaitedAt = Instant.ofEpochSecond((it * 2 + 1) * 1_000L)) }
        val list = Wishlist(wishes = wishes, awaited = editions)
        assertEquals(
            listOf("edition-e5", "wish-w5", "edition-e4", "wish-w4", "edition-e3", "wish-w3", "edition-e2", "wish-w2", "edition-e1", "wish-w1"),
            list.recentlyAdded.map { it.id },
        )
    }

    @Test
    fun `what can be had lists the last had first, wishes among them, and keeps twenty`() {
        val editions = (0 until 24).map { edition("out-$it", AwaitedState.AVAILABLE, availableSince = Instant.ofEpochSecond(it * 1_000L)) }
        val list = Wishlist(wishes = listOf(wished("w", Instant.ofEpochSecond(22_500))), awaited = editions + edition("coming", AwaitedState.ANNOUNCED, date = "2099-01-01"))
        val rail = list.rail(WishlistAvailability.AVAILABLE).map { it.id }
        assertEquals(20, rail.size)
        assertEquals(listOf("edition-out-23", "wish-w", "edition-out-22"), rail.take(3))
    }

    @Test
    fun `what is announced comes soonest first, a month alone after its days, the rest apart`() {
        val list = Wishlist(awaited = listOf(
            edition("late", AwaitedState.ANNOUNCED, date = "2099-03-02"),
            edition("soon", AwaitedState.ANNOUNCED, date = "2099-01-15"),
            edition("none", AwaitedState.UNANNOUNCED),
        ))
        assertEquals(listOf("edition-soon", "edition-late"), list.rail(WishlistAvailability.DATED).map { it.id })
        assertEquals(listOf("edition-none"), list.rail(WishlistAvailability.UNDATED).map { it.id })
    }

    @Test
    fun `only what a friend can buy makes gift ideas`() {
        assertFalse(Wishlist(awaited = listOf(edition("none", AwaitedState.UNANNOUNCED))).hasGiftIdeas)
        assertTrue(Wishlist(awaited = listOf(edition("out", AwaitedState.AVAILABLE))).hasGiftIdeas)
        assertTrue(Wishlist(wishes = listOf(wished("w", Instant.EPOCH))).hasGiftIdeas)
    }

    @Test
    fun `what can be had says how long ago`() {
        val now = Instant.ofEpochSecond(1_000_000)
        val today = WishlistEntry.OfEdition(edition("today", AwaitedState.AVAILABLE, availableSince = now))
        val days = WishlistEntry.OfEdition(edition("days", AwaitedState.AVAILABLE, availableSince = now.minusSeconds(4 * 86_400)))
        assertEquals(L("Aujourd'hui"), today.foot(WishlistRail.Availability(WishlistAvailability.AVAILABLE), now).text)
        assertEquals(L("Il y a %lldj", 4), days.foot(WishlistRail.Availability(WishlistAvailability.AVAILABLE), now).text)
    }

    @Test
    fun `a way in narrows the editions too`() {
        val list = Wishlist(awaited = listOf(edition("own", AwaitedState.UNANNOUNCED), edition("friend", AwaitedState.UNANNOUNCED, recommendedBy = "Sophie")))
        assertEquals(listOf("friend"), list.narrowed(WishlistSource.FRIEND).awaited.map { it.id })
        assertEquals(listOf(WishlistSource.LIBRARY, WishlistSource.FRIEND), list.sources)
    }
}

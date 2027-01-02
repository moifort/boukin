package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.features.discover.components.pages.store
import com.polyforms.boukin.features.news.NewsCard
import com.polyforms.boukin.features.news.NewsFixtures
import com.polyforms.boukin.features.news.NewsShelfItem
import com.polyforms.boukin.features.series.components.organisms.store
import com.polyforms.boukin.shared.DiscoveredVolume
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UnownedBookStoreTest {
    private val lizzie = Release.Seller("Lizzie", "https://www.lizzie.audio/livre/seul-sur-mars")
    private val page = "https://www.audible.fr/pd/B0HNPC2DBH"

    private fun release(format: ReleaseFormat, storeURL: String? = null) = Release.listed(
        key = "seul-sur-mars", title = "Seul sur Mars", authors = listOf("Andy Weir"), releaseFormat = format,
        state = AwaitedState.ANNOUNCED, storeURL = storeURL,
    )

    @Test
    fun aReleaseSoldByNeitherStoreIsOrderedFromTheSellerNamed() {
        assertNull(release(ReleaseFormat.AUDIOBOOK).store)
        assertEquals(
            UnownedBookStore(lizzie.url, UnownedBookStore.Seller.Named("Lizzie")),
            release(ReleaseFormat.AUDIOBOOK).copy(seller = lizzie).store,
        )
    }

    @Test
    fun audibleAndAmazonComeBeforeAnyOtherSeller() {
        assertEquals(UnownedBookStore.Seller.Audible, release(ReleaseFormat.AUDIOBOOK, page).copy(seller = lizzie).store?.seller)
        assertEquals(UnownedBookStore.Seller.Amazon, release(ReleaseFormat.BOOK, page).copy(seller = lizzie).store?.seller)
    }

    @Test
    fun aVolumeOfASagaIsOrderedAsItsPageAndItsCardSay() {
        val unsold = DiscoveredVolume(7, "Seul sur Mars", null, null, null, release = release(ReleaseFormat.BOOK))
        assertNull(unsold.store(isAudio = false, author = "Andy Weir"))
        val named = unsold.copy(release = unsold.release?.copy(seller = lizzie))
        assertEquals(UnownedBookStore.Seller.Named("Lizzie"), named.store(isAudio = false, author = "Andy Weir")?.seller)
        assertEquals(UnownedBookStore.Seller.Amazon, named.copy(isbn13 = "9782017227311").store(isAudio = false, author = "Andy Weir")?.seller)
    }

    /** A seller named has no link among the facts: the button leads there. */
    @Test
    fun onlyAudibleAndAmazonCloseTheFacts() {
        assertEquals("audible", UnownedBookStore(page, UnownedBookStore.Seller.Audible).factLink?.id)
        assertEquals("amazon", UnownedBookStore(page, UnownedBookStore.Seller.Amazon).factLink?.id)
        assertNull(UnownedBookStore(page, UnownedBookStore.Seller.Named("Lizzie")).factLink)
    }

    @Test
    fun aReleaseToComeSaysWhoAnnouncesItAndOneOutDoesNot() {
        val piranesi = NewsFixtures.upcoming.first { it.id == "author~piranesi" }
        assertEquals("Bloomsbury", NewsShelfItem(NewsCard.Upcoming(piranesi), "").announcer)
        assertNull(NewsShelfItem(NewsCard.Upcoming(piranesi), "", standing = "6 nov.").announcer)
    }
}

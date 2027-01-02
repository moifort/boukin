package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.influencers.SocialPlatform
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.L
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

/** A book added from a shared screenshot says the network it came from, never that it was scanned. */
class SharedOriginTest {
    private val edition = AwaitedEdition(
        "id", ReleaseFormat.AUDIOBOOK, AwaitedState.UNANNOUNCED, "Dune", "Dune", BookLanguage.EN,
        emptyList(), null, null, null, null, null, "me",
    )
    private val wish = Wish("wish", "Dune", emptyList(), BookFormat.BOOK, null, null, null, null, null, Wish.Origin.SCAN, "@lecturesdelea", null, Instant.now())

    @Test
    fun `an edition awaited from a shared screenshot says its network`() {
        assertEquals(L("Scanné"), WishlistEntry.OfEdition(edition).homeFoot)
        assertEquals("TikTok", WishlistEntry.OfEdition(edition.copy(sharedOn = SocialPlatform.TIKTOK)).homeFoot)
        assertEquals(L("Partagé"), WishlistEntry.OfEdition(edition.copy(sharedOn = SocialPlatform.OTHER)).homeFoot)
    }

    @Test
    fun `a wish from a shared screenshot was shared, not scanned`() {
        assertEquals(L("Scanné"), wish.originCaption)
        assertEquals(BookOrigin.Kind.SCAN, wish.bookOrigin.kind)
        val shared = wish.copy(sharedOn = SocialPlatform.INSTAGRAM)
        assertEquals("Instagram", shared.originCaption)
        assertEquals(BookOrigin.Kind.SHARE, shared.bookOrigin.kind)
    }
}

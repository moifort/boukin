package com.polyforms.shiori.features.wishlist

import com.apollographql.apollo.api.Optional
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookRecommendation
import com.polyforms.shiori.shared.L
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScanRecommendationTest {
    private val scan = Wish(
        "w", "Dune", listOf("Frank Herbert"), BookFormat.BOOK, null, null, null, null, null,
        Wish.Origin.SCAN, "@reader", null, Instant.EPOCH,
    )

    @Test fun awaitingUsesTheReviewedNameAndOmitsMissingNames() {
        val draft = BookDraft("Dune", recommendation = BookRecommendation("@reader"))
        assertEquals(Optional.Present("@reader"), AwaitedApi.scannedInput(draft).recommenderName)
        val anonymous = draft.copy(recommendation = BookRecommendation(comment = "Read this"))
        assertEquals(Optional.Absent, AwaitedApi.scannedInput(anonymous).recommenderName)
    }

    @Test fun wishesCreditScansAndFriendsButKeepOtherSourceCaptions() {
        assertEquals("@reader", scan.recommendedBy)
        assertEquals(L("Liste d'envies · conseillé par %@", "@reader"), scan.originLine)
        assertEquals("Alex", scan.copy(origin = Wish.Origin.FRIEND, originLabel = "Alex").recommendedBy)
        val anonymous = scan.copy(originLabel = null)
        assertNull(anonymous.recommendedBy)
        assertEquals(L("Liste d'envies · %@", anonymous.originCaption), anonymous.originLine)
        assertNull(scan.copy(origin = Wish.Origin.AWARD, originLabel = "Hugo").recommendedBy)
    }
}

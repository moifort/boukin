package com.polyforms.boukin.features.wishlist

import com.apollographql.apollo.api.Optional
import com.apollographql.apollo.api.getOrNull
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.book.graphQL
import com.polyforms.boukin.features.book.wordsOnTheList
import com.polyforms.boukin.features.discover.AwaitedApi
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookRecommendation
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

    @Test fun onlyTheWordsTypedInTheReviewGoAsARecommendation() {
        val nobody: BookRecommendation? = null
        assertEquals(Optional.Absent, nobody.wordsOnTheList)
        assertEquals(Optional.Absent, BookRecommendation("@reader").wordsOnTheList)
        val sent = BookRecommendation("@reader", "Read this").wordsOnTheList.getOrNull()
        assertEquals(Optional.Present("@reader"), sent?.recommenderName)
        assertEquals(Optional.Present("Read this"), sent?.comment)
        // Null is said, to forget the one there.
        assertEquals(Optional.Present(null), nobody.graphQL)
    }

    @Test fun wishesCreditScansAndFriendsButKeepOtherSourceCaptions() {
        assertEquals("@reader", scan.recommendedBy)
        // Their bubble under "Commentaires" says it.
        assertNull(scan.originLine)
        assertEquals("Alex", scan.copy(origin = Wish.Origin.FRIEND, originLabel = "Alex").recommendedBy)
        val anonymous = scan.copy(originLabel = null)
        assertNull(anonymous.recommendedBy)
        assertEquals(anonymous.originCaption, anonymous.originLine)
        assertNull(scan.copy(origin = Wish.Origin.AWARD, originLabel = "Hugo").recommendedBy)
    }
}

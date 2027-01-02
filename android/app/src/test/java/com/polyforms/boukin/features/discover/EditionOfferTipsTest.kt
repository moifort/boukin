package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.features.influencers.SocialPlatform
import com.polyforms.boukin.shared.pills
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EditionOfferTipsTest {
    private val draft = BookDraft("Dune", listOf("Frank Herbert"))

    @Test
    fun `an edition awaited already still shows where the menu is`() {
        val formats = listOf(ReleaseFormat.BOOK, ReleaseFormat.AUDIOBOOK)
        val offer = EditionOffer(formats, formats.map { AwaitedEdition.pending(it, draft) })
        assertEquals(listOf(DiscoveryTip.AWAIT_TRANSLATION, DiscoveryTip.AWAIT_AUDIO), offer.tips)
        assertEquals(emptyList<DiscoveryTip>(), EditionOffer().tips)
    }

    @Test
    fun `one genre alone is offered only to be taken off`() {
        val one = listOf(BookGenre.CRIME)
        assertEquals(emptyList<BookGenre>(), one.pills(picked = null))
        assertEquals(one, one.pills(picked = BookGenre.CRIME))
        assertEquals(one + BookGenre.POETRY, (one + BookGenre.POETRY).pills(picked = null))
    }

    @Test
    fun `somebody else named leaves the network of the screenshot`() {
        val read = draft.copy(recommendation = BookRecommendation("Marc"), recommendedOn = SocialPlatform.entries.first())
        assertEquals(SocialPlatform.entries.first(), read.correct(BookRecommendation("Marc", "À lire")).recommendedOn)
        assertNull(read.correct(BookRecommendation("Léa")).recommendedOn)
        assertNull(read.correct(null).recommendation)
    }
}

package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.discover.components.pages.publisherTagOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

/** Which pages of a book not in the library tag its publisher: a release while it is news. */
class PublisherTagTest {
    private fun tag(date: String?, isOut: Boolean? = null, stateTag: String? = null, publisher: String? = "Bragelonne") =
        publisherTagOf(publisher, date, isOut, stateTag)

    private fun day(offset: Long) = LocalDate.now().plusDays(offset).toString()

    @Test
    fun aReleaseToComeNamesItsPublisherDatedOrNot() {
        assertEquals("Bragelonne", tag(day(20)))
        assertEquals("Bragelonne", tag(null))
    }

    @Test
    fun aPublisherNobodyKnowsDrawsNoTag() = assertNull(tag(day(20), publisher = null))

    @Test
    fun aReleaseJustOutStillNamesItAnOlderOneDoesNot() {
        assertEquals("Bragelonne", tag(day(-3), isOut = true))
        assertNull(tag(day(-800), isOut = true))
        assertNull(tag(null, isOut = true))
    }

    /** The publisher known then is the original's. */
    @Test
    fun anEditionNobodyAnnouncedNamesNobody() = assertNull(tag(null, stateTag = "Pas annoncé"))
}

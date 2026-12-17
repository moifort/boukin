package com.polyforms.shiori.features.series

import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The id of a saga's other editions, read from the id of one of them. */
class SeriesEditionTest {
    @Test
    fun `an edition id is the saga key, its recording and its language`() {
        assertEquals("saga--a~fr", SeriesEdition(BookLanguage.FR, BookFormat.BOOK).seriesId("saga--a--audio~en"))
        assertEquals("saga--a--audio", SeriesEdition(null, BookFormat.AUDIOBOOK).seriesId("saga--a"))
        assertEquals("firefall--peter-watts~fr", SeriesEdition(BookLanguage.FR, BookFormat.BOOK).seriesId("firefall--peter-watts--audio~fr"))
        assertEquals("sun-eater--christopher-ruocchio--audio~fr", SeriesEdition(BookLanguage.FR, BookFormat.AUDIOBOOK).seriesId("sun-eater--christopher-ruocchio~en"))
    }

    @Test
    fun `a recording is told`() {
        assertTrue("firefall--peter-watts--audio~fr".heardSaga)
        assertFalse("firefall--peter-watts~fr".heardSaga)
    }
}

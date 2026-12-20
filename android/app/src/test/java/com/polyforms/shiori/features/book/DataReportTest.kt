package com.polyforms.shiori.features.book

import com.polyforms.shiori.shared.Book
import org.junit.Assert.*
import org.junit.Test

class DataReportTest {
    @Test fun onlyRecordsHaveIdsAndOnlyOtherSendsNotes() {
        val report = DataReport(Book("one", "Title", listOf("A"), status = com.polyforms.shiori.shared.ReadingStatus.READ), ReportPlace.DISCOVERY, Problem.OTHER, "  note ")
        assertNull(report.recordId)
        assertEquals("one", report.copy(place = ReportPlace.FRIEND).recordId)
        assertEquals("one", report.copy(place = ReportPlace.LIBRARY).recordId)
        assertEquals("note", report.detail)
        assertNull(report.copy(problem = Problem.WRONG_BOOK).detail)
        assertFalse(Problem.OTHER.accepts("   "))
        assertTrue(Problem.OTHER.accepts("x".repeat(1000)))
        assertFalse(Problem.OTHER.accepts("x".repeat(1001)))
    }
}

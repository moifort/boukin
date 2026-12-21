package com.polyforms.shiori.features.book

import org.junit.Assert.*
import org.junit.Test
import com.polyforms.shiori.features.book.components.pages.reportHeight

class ReportHeightTest {
    @Test fun sendingKeepsTheVisibleHeightUntilRetry() {
        assertEquals(420, reportHeight(420, null))
        assertEquals(420, reportHeight(710, 420))
        assertEquals(420, reportHeight(120, 420))
        assertEquals(710, reportHeight(710, null))
    }
}

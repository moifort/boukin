package com.polyforms.shiori.shared

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DistributionChannelTest {
    private val dsn = "https://key@sentry.example/1"

    @Test
    fun `a release build installed by Play reports`() {
        assertTrue(DistributionChannel.reportsToSentry(debug = false, dsn = dsn, installer = "com.android.vending"))
    }

    @Test
    fun `a debug build never reports, wherever it came from`() {
        assertFalse(DistributionChannel.reportsToSentry(debug = true, dsn = dsn, installer = "com.android.vending"))
    }

    @Test
    fun `a release build pushed by adb or another store does not report`() {
        assertFalse(DistributionChannel.reportsToSentry(debug = false, dsn = dsn, installer = null))
        assertFalse(DistributionChannel.reportsToSentry(debug = false, dsn = dsn, installer = "com.google.android.packageinstaller"))
    }

    @Test
    fun `a build without a DSN does not report`() {
        assertFalse(DistributionChannel.reportsToSentry(debug = false, dsn = "", installer = "com.android.vending"))
    }
}

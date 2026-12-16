package com.polyforms.shiori.shared

import org.junit.Assert.assertEquals
import org.junit.Test

class ClientIdentityTest {
    @Test
    fun `the first token names the app and its build`() {
        assertEquals(
            "Shiori/1690 (Android 16; com.polyforms.shiori.app)",
            ClientIdentity.userAgent("Shiori", 1690, "16", "com.polyforms.shiori.app"),
        )
    }

    @Test
    fun `the end-to-end build names itself apart`() {
        assertEquals(
            "Shiori-E2E/1 (Android 16; com.polyforms.shiori.app.e2e)",
            ClientIdentity.userAgent("Shiori-E2E", 1, "16", "com.polyforms.shiori.app.e2e"),
        )
    }

    @Test
    fun `an unknown Android release still gives a user agent`() {
        assertEquals(
            "Shiori/1 (Android ?; com.polyforms.shiori.app)",
            ClientIdentity.userAgent("Shiori", 1, null, "com.polyforms.shiori.app"),
        )
    }
}

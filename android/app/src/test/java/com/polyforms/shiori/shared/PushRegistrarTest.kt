package com.polyforms.shiori.shared

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PushRegistrarTest {
    @Test
    fun `an unasked Android 13 install is not determined even while notifications report disabled`() {
        assertEquals(
            NotificationAuthorization.NOT_DETERMINED,
            PushRegistrar.authorizationStatus(sdkInt = 33, enabled = false, granted = false, asked = false),
        )
        assertEquals(
            NotificationAuthorization.NOT_DETERMINED,
            PushRegistrar.authorizationStatus(sdkInt = 35, enabled = false, granted = false, asked = false),
        )
    }

    @Test
    fun `granting permission authorizes alerts unless system settings turn them off`() {
        assertEquals(
            NotificationAuthorization.AUTHORIZED,
            PushRegistrar.authorizationStatus(sdkInt = 33, enabled = true, granted = true, asked = true),
        )
        assertEquals(
            NotificationAuthorization.AUTHORIZED,
            PushRegistrar.authorizationStatus(sdkInt = 33, enabled = true, granted = true, asked = false),
        )
        assertEquals(
            NotificationAuthorization.DENIED,
            PushRegistrar.authorizationStatus(sdkInt = 33, enabled = false, granted = true, asked = true),
        )
    }

    @Test
    fun `a prior refusal on Android 13 stays denied`() {
        assertEquals(
            NotificationAuthorization.DENIED,
            PushRegistrar.authorizationStatus(sdkInt = 33, enabled = false, granted = false, asked = true),
        )
    }

    @Test
    fun `pre-Android 13 follows the system notifications toggle alone`() {
        assertEquals(
            NotificationAuthorization.AUTHORIZED,
            PushRegistrar.authorizationStatus(sdkInt = 32, enabled = true, granted = false, asked = false),
        )
        assertEquals(
            NotificationAuthorization.DENIED,
            PushRegistrar.authorizationStatus(sdkInt = 32, enabled = false, granted = true, asked = false),
        )
    }

    @Test
    fun `tagged alerts share one notification id so a new alert replaces the last of its kind`() {
        assertEquals(0, PushRegistrar.notificationId(tag = "release", messageId = "msg-1"))
        assertEquals(
            PushRegistrar.notificationId(tag = "release", messageId = "msg-1"),
            PushRegistrar.notificationId(tag = "release", messageId = "msg-2"),
        )
    }

    @Test
    fun `untagged alerts keep distinct notification ids`() {
        assertNotEquals(
            PushRegistrar.notificationId(tag = null, messageId = "msg-1"),
            PushRegistrar.notificationId(tag = null, messageId = "msg-2"),
        )
    }

    @Test
    fun `an alert whose link is the home's opens it on what the alert told`() {
        val told = PushRegistrar.homeRoute("shiori://home", "« Fondation » est sorti.")
        assertEquals("release", told?.destination)
        assertEquals("« Fondation » est sorti.", told?.alert)
        val silent = PushRegistrar.homeRoute("shiori://home", null)
        assertEquals("home", silent?.destination)
        assertNull(silent?.alert)
    }

    @Test
    fun `another link is not the home's`() {
        assertNull(PushRegistrar.homeRoute("shiori://news", "« Fondation » est sorti."))
        assertNull(PushRegistrar.homeRoute(null, "« Fondation » est sorti."))
    }
}

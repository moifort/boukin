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
    fun `two alerts keep their own notification, so none replaces another still unread`() {
        assertNotEquals(PushRegistrar.notificationId("msg-1"), PushRegistrar.notificationId("msg-2"))
    }

    @Test
    fun `a release alert opens the home on what it told`() {
        val told = PushRegistrar.homeRoute("shiori://home", "translation", "« Fondation » est sorti.")
        assertEquals("release", told?.destination)
        assertEquals("« Fondation » est sorti.", told?.alert)
    }

    @Test
    fun `a recommendation, or a release whose words are missing, opens the home on its top`() {
        val recommended = PushRegistrar.homeRoute("shiori://home", "recommendation", "Léa vous conseille « Fondation ».")
        assertEquals("home", recommended?.destination)
        assertNull(recommended?.alert)
        assertEquals("home", PushRegistrar.homeRoute("shiori://home", "translation", null)?.destination)
        assertEquals("home", PushRegistrar.homeRoute("shiori://home", null, null)?.destination)
    }

    @Test
    fun `another link is not the home's`() {
        assertNull(PushRegistrar.homeRoute("shiori://news", "translation", "« Fondation » est sorti."))
        assertNull(PushRegistrar.homeRoute(null, "translation", "« Fondation » est sorti."))
    }
}

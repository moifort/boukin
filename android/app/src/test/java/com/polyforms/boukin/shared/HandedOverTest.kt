package com.polyforms.boukin.shared

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class HandedOverTest {
    @Test
    fun `what came before the screen waits for it, and is not handed to the next one`() = runTest(UnconfinedTestDispatcher()) {
        val alerts = MutableSharedFlow<String>(replay = 1, extraBufferCapacity = 1)
        val taken = mutableListOf<String>()
        alerts.tryEmit("tapped before the screen")

        val screen = launch { alerts.collectOnce { taken += "first: $it" } }
        screen.cancel()
        val rebuilt = launch { alerts.collectOnce { taken += "rebuilt: $it" } }
        assertEquals(listOf("first: tapped before the screen"), taken)

        alerts.tryEmit("tapped since")
        assertEquals(listOf("first: tapped before the screen", "rebuilt: tapped since"), taken)
        rebuilt.cancel()
    }
}

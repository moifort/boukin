package com.polyforms.boukin.features.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class AudibleOnlyViewModelTest {
    private fun client(held: Boolean = false, onSet: suspend (Boolean) -> Unit = {}) = object : AudibleOnlyClient {
        override suspend fun audibleOnly() = held
        override suspend fun setAudibleOnly(enabled: Boolean) = onSet(enabled)
    }

    @Test
    fun `it opens on what the account holds`() = runBlocking {
        val viewModel = AudibleOnlyViewModel(client(held = true))
        assertFalse(viewModel.isOn)

        viewModel.load()

        assertTrue(viewModel.isOn)
    }

    @Test
    fun `a choice is sent and kept`() = runBlocking {
        val sent = mutableListOf<Boolean>()
        val viewModel = AudibleOnlyViewModel(client { sent += it })
        viewModel.load()

        viewModel.set(true)
        // An answer read before the choice does not take it back.
        viewModel.load()

        assertEquals(listOf(true), sent)
        assertTrue(viewModel.isOn)
        assertEquals(0, viewModel.refusals)
    }

    @Test
    fun `a refused choice goes back`() = runBlocking {
        val viewModel = AudibleOnlyViewModel(client(held = true) { throw IOException("offline") })
        viewModel.load()

        viewModel.set(false)

        assertTrue(viewModel.isOn)
        assertEquals(1, viewModel.refusals)
    }

    @Test
    fun `a choice refused while loading falls back on the account`() = runBlocking {
        val answer = CompletableDeferred<Unit>()
        val viewModel = AudibleOnlyViewModel(client(held = true) {
            answer.await()
            throw IOException("offline")
        })

        val choice = launch { viewModel.set(false) }
        yield()
        viewModel.load()
        answer.complete(Unit)
        choice.join()

        assertTrue(viewModel.isOn)
    }

    @Test
    fun `a switch flicked back sends the last choice`() = runBlocking {
        val answer = CompletableDeferred<Unit>()
        val sent = mutableListOf<Boolean>()
        val viewModel = AudibleOnlyViewModel(client { enabled ->
            sent += enabled
            if (enabled) answer.await()
        })
        viewModel.load()

        val first = launch { viewModel.set(true) }
        yield()
        viewModel.set(false)
        answer.complete(Unit)
        first.join()

        assertEquals(listOf(true, false), sent)
        assertFalse(viewModel.isOn)
    }
}

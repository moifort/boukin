package com.polyforms.shiori.features.settings

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import java.time.LocalDate

class LibraryExportViewModelTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val folder get() = File(temporary.root, "library-export")

    private fun client(onEmpty: suspend () -> Boolean = { false }, onCsv: suspend () -> String = { "title\r\n" }) = object : LibraryExportClient {
        override suspend fun isEmpty() = onEmpty()
        override suspend fun csv() = onCsv()
    }

    @Test
    fun `an export hands over a file named after the day, alone in its folder`() = runBlocking {
        folder.mkdirs()
        File(folder, "Boukin 2025-12-31.csv").writeText("before")
        val viewModel = LibraryExportViewModel(folder, client(onCsv = { "title\r\nL'Étranger\r\n" })) { LocalDate.of(2026, 1, 1) }

        viewModel.export()

        assertEquals("Boukin 2026-01-01.csv", viewModel.file?.name)
        assertEquals("title\r\nL'Étranger\r\n", viewModel.file?.readText())
        assertEquals(listOf("Boukin 2026-01-01.csv"), folder.list()?.toList())
        assertEquals(LibraryExportState.READY, viewModel.state)
    }

    @Test
    fun `a failed export says so and can be tried again`() = runBlocking {
        var refused = true
        val viewModel = LibraryExportViewModel(folder, client(onCsv = { if (refused) throw IOException("offline") else "title\r\n" }))

        viewModel.export()
        assertEquals(LibraryExportState.FAILED, viewModel.state)
        assertNull(viewModel.file)

        refused = false
        viewModel.export()
        assertEquals(LibraryExportState.READY, viewModel.state)
        assertNotNull(viewModel.file)
    }

    @Test
    fun `an empty library exports nothing`() = runBlocking {
        var asked = false
        val viewModel = LibraryExportViewModel(folder, client(onEmpty = { true }, onCsv = { asked = true; "" }))

        viewModel.load()
        viewModel.export()

        assertEquals(LibraryExportState.EMPTY, viewModel.state)
        assertTrue(!asked)
    }

    @Test
    fun `an unanswered opening leaves the row tappable`() = runBlocking {
        val viewModel = LibraryExportViewModel(folder, client(onEmpty = { throw IOException("offline") }))

        viewModel.load()

        assertEquals(LibraryExportState.READY, viewModel.state)
    }
}

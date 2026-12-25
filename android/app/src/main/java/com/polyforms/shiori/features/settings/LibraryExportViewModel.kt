package com.polyforms.shiori.features.settings

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.time.LocalDate

/** Where the export of the library stands, as its row draws it. */
enum class LibraryExportState {
    READY,

    /** Neither book nor wish: nothing to export. */
    EMPTY,
    PREPARING,
    FAILED,
}

/** What the export asks of the server: `live` goes through `SettingsApi`, a test builds its own. */
interface LibraryExportClient {
    /** Whether there is neither book nor wish to export. */
    suspend fun isEmpty(): Boolean

    /** The whole library and the wish list, as CSV. */
    suspend fun csv(): String

    companion object {
        val live: LibraryExportClient = object : LibraryExportClient {
            override suspend fun isEmpty() = SettingsApi.libraryIsEmpty()
            override suspend fun csv() = SettingsApi.libraryCsv()
        }
    }
}

/** "Exporter ma bibliothèque": reads the file when the reader asks for it, then hands it to the share sheet. */
class LibraryExportViewModel(
    private val folder: File,
    private val client: LibraryExportClient = LibraryExportClient.live,
    private val today: () -> LocalDate = LocalDate::now,
) {
    var state by mutableStateOf(LibraryExportState.READY)
        private set

    /** The file ready to share, until the share sheet takes it. */
    var file by mutableStateOf<File?>(null)

    /** Asked when the settings open. A failure leaves the row tappable: the export itself says when the server cannot be reached. */
    suspend fun load() {
        try {
            val isEmpty = client.isEmpty()
            // A tap may have come before the answer: its state stands.
            if (state != LibraryExportState.READY && state != LibraryExportState.EMPTY) return
            state = if (isEmpty) LibraryExportState.EMPTY else LibraryExportState.READY
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            reportError(error)
        }
    }

    suspend fun export() {
        if (state != LibraryExportState.READY && state != LibraryExportState.FAILED) return
        state = LibraryExportState.PREPARING
        try {
            file = write(client.csv())
            state = LibraryExportState.READY
        } catch (error: Exception) {
            if (isCancellation(error)) {
                state = LibraryExportState.READY
                throw error
            }
            reportError(error)
            state = LibraryExportState.FAILED
        }
    }

    /**
     * Writes the export under the name the reader finds it by, "Boukin 2026-12-24.csv", in place of
     * the one before: the file is the reader's library, so the app never keeps more than the last.
     */
    private suspend fun write(csv: String): File = withContext(Dispatchers.IO) {
        folder.deleteRecursively()
        if (!folder.mkdirs() && !folder.isDirectory) throw IOException("library export folder not created")
        File(folder, "Boukin ${today()}.csv").apply { writeText(csv) }
    }

    companion object {
        /** The folder of the cache the share sheet may read from (`res/xml/shared_files.xml`). */
        const val FOLDER = "library-export"
    }
}

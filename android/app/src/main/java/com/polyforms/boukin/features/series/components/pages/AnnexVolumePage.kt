package com.polyforms.boukin.features.series.components.pages

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.discover.components.pages.UnownedBookPage
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SystemTint
import com.polyforms.boukin.shared.Volume
import com.polyforms.boukin.shared.VolumeKind
import com.polyforms.boukin.shared.book.BookState

/**
 * A volume of the saga filed at no number — a prequel, a novella, a companion — that the reader
 * does not hold, with what its cover in the saga knows of it.
 */
data class AnnexVolume(
    val volume: Volume,
    /** The title and cover of the edition opened. */
    val title: String,
    val coverURL: String?,
    val author: String,
    /** The format a "+" takes it in: the saga's. */
    val format: BookFormat,
    /** The key of the author's page. */
    val authorKey: String? = null,
) {
    val id: String get() = volume.id

    /** Drawn as a book to have is. */
    val book: Book
        get() = Book(
            id = "annex-$id",
            title = title,
            authors = listOf(author),
            authorKeys = authorKey?.let { listOf(it) },
            format = format,
            coverURL = coverURL,
            status = ReadingStatus.TO_READ,
        )
}

/**
 * An annex volume opened from its cover, as a main volume opens its page: drawn as every book the
 * reader does not hold ([UnownedBookPage]), its kind in the saga on the detail line, and
 * "+ Ajouter" for the pile or the books read.
 */
@Composable
fun AnnexVolumePage(
    annex: AnnexVolume,
    /** The volume as drawn, under the cover picked on this page. */
    book: Book = annex.book,
    onEditionCover: (String) -> Unit = {},
    onAdd: suspend (ReadingStatus, BookFormat, Boolean) -> Unit,
) {
    UnownedBookPage(
        book = book,
        onEditionCover = onEditionCover,
        releaseDate = annex.volume.publishedIn?.toString(),
        store = null,
        isAlerted = false,
        onToggleBell = {},
        state = BookState(annex.volume.kind.label, SystemTint.GRAY),
        isOut = true,
        isAdded = false,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAddInFormat = { addition, format, hidden -> onAdd(if (addition == UnownedBookAddition.READ) ReadingStatus.READ else ReadingStatus.TO_READ, format, hidden) },
    )
}

@Preview(showBackground = true)
@Composable
private fun AnnexVolumePagePreview() = PreviewSurface {
    AnnexVolumePage(
        AnnexVolume(
            volume = Volume(number = null, title = "Le Fils de l'aube", publishedIn = 2023, kind = VolumeKind.PREQUEL),
            title = "Le Fils de l'aube",
            coverURL = null,
            author = "Pierce Brown",
            format = BookFormat.BOOK,
        ),
    ) { _, _, _ -> }
}

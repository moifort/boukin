package com.polyforms.shiori.features.series

import com.polyforms.shiori.features.home.Dashboard
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.FollowedSeries
import com.polyforms.shiori.shared.ReadingStatus

/**
 * What the card, row or book that opens a saga already knows of it: its name, its author and a few
 * covers, which the page stands on while its first answer is on its way, rather than on a loader.
 */
data class SeriesOpening(
    val name: String,
    val author: String,
    /** Up to three covers, in reading order: the hero's fan. */
    val covers: List<Book> = emptyList(),
) {
    companion object {

        /** The saga as a shelf lists it. */
        fun of(saga: FollowedSeries) = SeriesOpening(saga.name, saga.author ?: "", saga.volumes.take(3))

        /** The saga of a book, from that book's page or card. */
        fun of(book: Book): SeriesOpening? {
            val series = book.series?.takeIf { it.name.isNotEmpty() } ?: return null
            return SeriesOpening(series.name, book.authors.joinToString(", "), listOf(book))
        }

        /** The saga as a Home card draws it: its name and first cover. */
        fun of(saga: Dashboard.SeriesProgress): SeriesOpening {
            val cover = Book(
                id = "saga-${saga.id}",
                title = saga.name,
                authors = emptyList(),
                format = if (saga.isAudio) BookFormat.AUDIOBOOK else BookFormat.BOOK,
                coverURL = saga.coverURL,
                status = ReadingStatus.TO_READ,
            )
            return SeriesOpening(saga.name, "", if (saga.coverURL == null) emptyList() else listOf(cover))
        }
    }
}

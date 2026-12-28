package com.polyforms.shiori.features.friends

import com.polyforms.shiori.shared.BookFormat

/**
 * The ways a book can be taken: in print — this format, or a plain book when this one is a
 * recording — and as a recording, save for a drawn story, which has none.
 */
val BookFormat.takenAs: List<BookFormat>
    get() = if (isDrawn) listOf(this) else listOf(if (this == BookFormat.AUDIOBOOK) BookFormat.BOOK else this, BookFormat.AUDIOBOOK)

/**
 * The same once Audible was asked: no recording when it sells none, and the rare drawn story it
 * does sell taken heard too.
 */
fun BookFormat.takenAs(audio: AudioAvailability?): List<BookFormat> {
    val print = takenAs.filter { it != BookFormat.AUDIOBOOK }
    val offersAudio = if (isDrawn) audio == AudioAvailability.AVAILABLE else audio != AudioAvailability.UNAVAILABLE
    return if (offersAudio) print + BookFormat.AUDIOBOOK else print
}

/** What its first volume is, which is the one a "+" takes. */
val FriendSaga.takenFormat: BookFormat
    get() = volumes.firstOrNull()?.format ?: if (isAudio) BookFormat.AUDIOBOOK else BookFormat.BOOK

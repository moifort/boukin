package com.polyforms.shiori.features.series

import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage

/** An edition of a saga: its language and whether it is read or heard. Each is a catalogue of its own on the server. */
data class SeriesEdition(val language: BookLanguage?, val format: BookFormat) {
    val id: String get() = "${language?.name?.lowercase() ?: "-"}-${format.name.lowercase()}"

    val isAudio: Boolean get() = format == BookFormat.AUDIOBOOK

    /**
     * The id of this edition of the saga another id names: the saga's key, `--audio` for a
     * recording, then its language after the `~`.
     */
    fun seriesId(from: String): String {
        var saga = from
        val at = saga.lastIndexOf('~')
        if (at >= 0 && BookLanguage.of(saga.substring(at + 1)) != null) saga = saga.substring(0, at)
        saga = saga.removeSuffix("--audio")
        if (isAudio) saga += "--audio"
        return language?.let { "$saga~${it.name.lowercase()}" } ?: saga
    }
}

/** Whether this series id names the recording of a saga: its key ends in `--audio`, before the language. */
val String.heardSaga: Boolean get() = substringBeforeLast('~').endsWith("--audio")

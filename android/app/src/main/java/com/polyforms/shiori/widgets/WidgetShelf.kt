package com.polyforms.shiori.widgets

import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.math.roundToInt

enum class ShelfKind { READING, PILE, RELEASES, STATISTICS, OVERVIEW }

@Serializable
data class WidgetBook(
    val id: String,
    val title: String,
    val subtitle: String = "",
    val page: Int? = null,
    val pages: Int? = null,
    val percentage: Int? = null,
    val date: String? = null,
    val reason: String? = null,
    val asin: String? = null,
) {
    val percent: Int?
        get() = if (page != null && pages != null && pages > 0) {
            (100.0 * page / pages).roundToInt().coerceIn(0, 100)
        } else percentage
}

@Serializable
data class WidgetAudio(
    val book: WidgetBook,
    val playing: Boolean = false,
    val elapsed: Double = 0.0,
    val duration: Double = 0.0,
    val updated: Long = 0,
    /** Epoch milliseconds of a play or seek. Loading a paused title does not count. */
    val listenedAt: Long? = null,
)

@Serializable
data class WidgetShelf(
    val reading: List<WidgetBook> = emptyList(),
    val dashboardAt: Long? = null,
    val pile: List<WidgetBook> = emptyList(),
    val pileCount: Int = 0,
    val releases: List<WidgetBook> = emptyList(),
    val discoveries: List<WidgetBook> = emptyList(),
    val discoveryMonth: String = "",
    val year: Int = 0,
    val read: Int = 0,
    val pages: Int = 0,
    val hours: Int = 0,
    val months: List<Int> = emptyList(),
    val finished: List<WidgetBook> = emptyList(),
    val audio: WidgetAudio? = null,
) {
    /** The dashboard orders both formats. Only newer listening can replace its first title. */
    fun merging(player: WidgetAudio?): WidgetShelf {
        val asin = player?.book?.asin ?: return this
        val matching = audio?.book?.takeIf { it.asin == asin }
        val newer = (player.listenedAt ?: Long.MIN_VALUE) > (dashboardAt ?: Long.MIN_VALUE)
        if (!newer && (matching == null || player.duration <= 0)) return this
        // The dashboard id also identifies the local thumbnail and the book detail link.
        val book = if (matching == null) player.book else player.book.copy(id = matching.id)
        return copy(reading = emptyList(), audio = player.copy(book = book))
    }

    fun current(at: Instant, offset: Int, zone: ZoneId = ZoneId.systemDefault()): WidgetShelf {
        val today = at.atZone(zone).toLocalDate()
        val sameYear = year == today.year
        val split = if (pile.isEmpty()) 0 else Math.floorMod(offset, pile.size)
        return copy(
            releases = releases.filter { it.date != null && it.date >= today.toString() },
            discoveries = if (discoveryMonth == YearMonth.from(at.atZone(ZoneOffset.UTC)).toString()) discoveries else emptyList(),
            pile = pile.drop(split) + pile.take(split),
            year = today.year,
            read = if (sameYear) read else 0,
            pages = if (sameYear) pages else 0,
            hours = if (sameYear) hours else 0,
            months = if (sameYear) months else emptyList(),
            finished = if (sameYear) finished else emptyList(),
        )
    }
}

package com.polyforms.boukin.shared

import kotlinx.serialization.Serializable
import java.text.NumberFormat

@Serializable
data class CommunityRating(
    val stars: Double,
    val count: Int,
    /** Whose readers rated it. Null when the rating did not record it. */
    val source: Source? = null,
) {
    /** The [label] is its name, the same in every language. */
    enum class Source(val label: String) { GOODREADS("Goodreads"), AMAZON("Amazon"), AUDIBLE("Audible") }

    val countLabel: String get() = when {
        count < 1000 -> count.toString()
        count < 1_000_000 -> "${count / 1000}k"
        else -> NumberFormat.getNumberInstance().apply { maximumFractionDigits = 1 }.format(count / 1e6) + "M"
    }
}

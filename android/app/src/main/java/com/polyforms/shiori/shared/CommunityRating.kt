package com.polyforms.shiori.shared

import kotlinx.serialization.Serializable
import java.text.NumberFormat

@Serializable
data class CommunityRating(val stars: Double, val count: Int) {
    val countLabel: String get() = when {
        count < 1000 -> count.toString()
        count < 1_000_000 -> "${count / 1000}k"
        else -> NumberFormat.getNumberInstance().apply { maximumFractionDigits = 1 }.format(count / 1e6) + "M"
    }
}

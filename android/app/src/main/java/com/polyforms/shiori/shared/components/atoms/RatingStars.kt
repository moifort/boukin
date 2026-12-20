package com.polyforms.shiori.shared.components.atoms

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.semantics.setProgress
import kotlin.math.abs
import kotlin.math.round
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import kotlin.math.ceil
import java.text.NumberFormat
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Column
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

enum class StarSymbol(val symbol: String) {
    FULL("star.fill"), HALF("star.leadinghalf.filled"), EMPTY("star");

    companion object {
        fun of(star: Int, rating: Double): StarSymbol = when {
            star <= rating -> FULL
            star - 0.5 <= rating -> HALF
            else -> EMPTY
        }
    }
}

/** "3,5": a rating as words say it, no trailing zero. */
val Double.starsText: String
    get() = NumberFormat.getNumberInstance().apply { maximumFractionDigits = 1; minimumFractionDigits = 0 }.format(this)

/** Five stars, filled to the rating: in the text's colour for the book's own, grey for one lent by its saga. */
@Composable
fun RatingStars(
    rating: Double,
    total: Int = 5,
    size: Dp = 11.dp,
    inherited: Boolean = false,
    monochrome: Boolean = false,
    tint: Color? = null,
) {
    val colors = Shiori.colors
    val filled = tint ?: when {
        monochrome -> colors.label
        inherited -> colors.secondaryLabel
        else -> colors.label
    }
    val empty = if (tint != null) tint.copy(alpha = 0.35f) else if (monochrome) colors.label.copy(alpha = 0.35f) else colors.gray.copy(alpha = 0.3f)
    val description = remember(rating, total, inherited) {
        if (inherited) {
            L("Note de la série : %@ sur %lld", rating.starsText, total)
        } else {
            L("Note : %@ sur %lld", rating.starsText, total)
        }
    }
    Row(Modifier.semantics { contentDescription = description }, horizontalArrangement = Arrangement.spacedBy(1.dp)) {
        for (star in 1..total) {
            val symbol = StarSymbol.of(star, rating)
            Icon(Symbol(symbol.symbol), null, Modifier.size(size), tint = if (symbol == StarSymbol.EMPTY) empty else filled)
        }
    }
}

/** Positions are measured from the leading edge, including the space before the first star. */
internal fun ratingAt(leading: Float, width: Float, total: Int, rating: Double, sliding: Boolean, allowsUnset: Boolean): Double {
    if (sliding && allowsUnset && leading < 0f) return 0.0
    val stars = (ceil(leading / width * total * 2).toDouble() / 2).coerceIn(1.0, total.toDouble())
    return if (!sliding && allowsUnset && stars == rating) 0.0 else stars
}

/** The stars the reader drags or taps; tapping the rating given takes it back. */
@Composable
fun InteractiveStarRating(
    rating: Double,
    onChange: (Double) -> Unit,
    total: Int = 5,
    allowsUnset: Boolean = true,
    scale: Float = 1f,
    tint: Color = Shiori.colors.label,
) {
    var pending by remember { mutableStateOf<Double?>(null) }
    val shown = pending ?: rating
    val haptics = LocalHapticFeedback.current
    val starWidth = 44.dp * scale
    val changeRating by rememberUpdatedState(onChange)
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val description = L("Note : %@ sur %lld", rating.starsText, total)
    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp), contentAlignment = Alignment.Center) {
        Row(
            Modifier
                .semantics {
                    contentDescription = description
                    val minimum = if (allowsUnset || rating == 0.0) 0f else 1f
                    progressBarRangeInfo = androidx.compose.ui.semantics.ProgressBarRangeInfo(
                        rating.toFloat(), minimum..total.toFloat(), ((total - minimum) * 2).toInt() - 1,
                    )
                    setProgress { value ->
                        val next = (round(value * 2) / 2).toDouble().coerceIn(0.0, total.toDouble())
                        changeRating(if (allowsUnset && next < 1 && rating <= 1) 0.0 else maxOf(1.0, next))
                        true
                    }
                }
                .pointerInput(rating, allowsUnset, total, rtl) {
                    val threshold = 12.dp.toPx()
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        var sliding = false
                        try {
                            while (true) {
                                val event = awaitPointerEvent()
                                val change = event.changes.singleOrNull() ?: break
                                if (change.id != down.id || change.isConsumed) break
                                val delta = change.position - down.position
                                if (!sliding && delta.getDistance() >= threshold) {
                                    if (abs(delta.y) >= abs(delta.x)) break
                                    sliding = true
                                }
                                if (!sliding && change.pressed) continue
                                change.consume()
                                val x = change.position.x
                                val leading = if (rtl) size.width - x else x
                                val next = ratingAt(leading, size.width.toFloat(), total, rating, sliding, allowsUnset)
                                if (next != pending) haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                if (!change.pressed) {
                                    changeRating(next)
                                    break
                                }
                                pending = next
                            }
                        } finally {
                            pending = null
                        }
                    }
                },
        ) {
            for (star in 1..total) {
                val symbol = StarSymbol.of(star, shown)
                val grow by animateFloatAsState(if (star.toDouble() == ceil(shown)) 1.15f else 1f, label = "star")
                Box(Modifier.size(starWidth), contentAlignment = Alignment.Center) {
                    Icon(
                        Symbol(symbol.symbol),
                        null,
                        Modifier.size(30.dp * scale).scale(grow),
                        tint = if (symbol == StarSymbol.EMPTY) tint.copy(alpha = 0.35f) else tint,
                    )
                }
            }
        }
    }
}

/** A heart for a favourite, else the stars. */
@Composable
fun OpinionMark(rating: Double?, isFavorite: Boolean, size: Dp = 11.dp, ratingIsInherited: Boolean = false) {
    when {
        isFavorite -> Icon(Symbol("heart.fill"), L("Favori"), Modifier.size(size), tint = Shiori.colors.label)
        ratingIsInherited && rating == 5.0 ->
            Icon(Symbol("heart.fill"), L("Série favorite"), Modifier.size(size), tint = Shiori.colors.secondaryLabel)
        rating != null -> RatingStars(rating, size = size, inherited = ratingIsInherited)
    }
}

@Preview(showBackground = true)
@Composable
private fun RatingStarsPreview() = PreviewSurface {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RatingStars(4.5)
        RatingStars(3.0, inherited = true)
        InteractiveStarRating(3.5, onChange = {})
        OpinionMark(5.0, isFavorite = true)
    }
}

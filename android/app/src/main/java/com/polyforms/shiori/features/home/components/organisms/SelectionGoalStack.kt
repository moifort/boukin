package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.heroInk
import com.polyforms.shiori.shared.components.styles.reduceMotion
import com.polyforms.shiori.shared.platform.LocalOnScreen
import com.polyforms.shiori.shared.shell.LocalIsUnderLaunchCurtain
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val ringSize = 90.dp
private val strokeWidth = 7.dp

/** The part of its share of the ring a stroke covers, its round ends taking the rest. */
private const val STROKE_SHARE = 0.565f

/**
 * How far a shelf just begun is from the month's selection, where the selection's cover will stand:
 * three blank covers, the front one carrying a ring of a stroke per book asked and the count inside
 * it.
 *
 * Each time its page is shown the covers fan out, the strokes fill one after the other while the
 * count climbs, and a glint crosses the front cover; then only the next book's stroke breathes.
 * With animations off it is drawn at once as it ends.
 */
@Composable
fun SelectionGoalStack(
    held: Int,
    required: Int,
    modifier: Modifier = Modifier,
    /** Whether the page it stands on is the one shown. */
    isShown: Boolean = true,
) {
    val still = reduceMotion()
    val isSeen = isShown && LocalOnScreen.current && !LocalIsUnderLaunchCurtain.current
    val fan = remember { Animatable(if (still) 1f else 0f) }
    val glint = remember { Animatable(0f) }
    // The strokes filled so far, while they fill.
    var filled by remember { mutableIntStateOf(0) }
    // The strokes are filled: a book added from then on fills its own.
    var isSettled by remember { mutableStateOf(still) }
    val drawn = if (isSettled) held else filled

    suspend fun rewind() {
        fan.snapTo(0f)
        glint.snapTo(0f)
        filled = 0
        isSettled = false
    }
    LaunchedEffect(isSeen, still) {
        if (still) {
            fan.snapTo(1f)
            isSettled = true
            return@LaunchedEffect
        }
        if (!isSeen) {
            // Out of sight first: a page half swiped keeps its ring.
            delay(500)
            return@LaunchedEffect rewind()
        }
        if (isSettled) return@LaunchedEffect
        rewind()
        delay(250)
        launch { fan.animateTo(1f, spring(dampingRatio = 0.65f, stiffness = 110f)) }
        for (book in 0 until minOf(held, required)) {
            delay(90)
            filled = book + 1
        }
        delay(300)
        isSettled = true
        glint.animateTo(1f, tween(900, easing = EaseInOut))
    }

    val said = L("%lld livres sur %lld", held, required)
    Box(modifier.size(150.dp, 206.dp).clearAndSetSemantics { contentDescription = said }, contentAlignment = Alignment.Center) {
        BlankCover(Modifier.fanned({ fan.value }, degrees = -7f, x = -14.dp, y = 4.dp))
        BlankCover(Modifier.fanned({ fan.value }, degrees = 6f, x = 14.dp, y = 6.dp))
        Box(contentAlignment = Alignment.Center) {
            BlankCover()
            // A band of light, crossing the front cover once.
            Canvas(Modifier.size(blankCoverSize).clip(blankCoverShape)) {
                val part = glint.value
                if (part == 0f || part == 1f) return@Canvas
                val band = Size(60.dp.toPx(), size.height * 1.4f)
                val x = size.width / 2 + (part * 2 - 1) * (size.width / 2 + 70.dp.toPx())
                rotate(15f, Offset(x, size.height / 2)) {
                    val left = x - band.width / 2
                    drawRect(
                        Brush.horizontalGradient(listOf(Color.White.copy(alpha = 0f), Color.White.copy(alpha = 0.28f), Color.White.copy(alpha = 0f)), left, left + band.width),
                        Offset(left, (size.height - band.height) / 2),
                        band,
                    )
                }
            }
            Ring(held, required, drawn, breathes = isSettled && !still && held < required)
            Count(drawn, required)
        }
    }
}

/** Where a cover behind the front one stands once the stack has opened. */
private fun Modifier.fanned(open: () -> Float, degrees: Float, x: Dp, y: Dp): Modifier = graphicsLayer {
    rotationZ = degrees * open()
    translationX = x.toPx() * open()
    translationY = y.toPx() * open()
}

@Composable
private fun Ring(held: Int, required: Int, drawn: Int, breathes: Boolean) {
    val ink = heroInk()
    val fills = (0 until required).map { book ->
        key(book) { animateFloatAsState(if (book < drawn) 1f else 0f, spring(dampingRatio = 0.75f, stiffness = 247f), label = "stroke") }
    }
    Box {
        Canvas(Modifier.size(ringSize)) {
            fills.forEachIndexed { book, fill ->
                stroke(book, required, 1f, ink, 0.22f)
                stroke(book, required, fill.value, ink, 1f)
            }
        }
        if (breathes) {
            key(held) {
                val breath = rememberInfiniteTransition(label = "nextStroke")
                    .animateFloat(0f, 0.5f, infiniteRepeatable(tween(1_500, easing = EaseInOut), RepeatMode.Reverse), label = "breath")
                Canvas(Modifier.size(ringSize)) { stroke(held, required, 1f, ink, breath.value) }
            }
        }
    }
}

/** A book's stroke of the ring, the first one starting at noon. */
private fun DrawScope.stroke(book: Int, required: Int, filled: Float, ink: Color, alpha: Float) {
    if (filled <= 0f) return
    val share = 360f / maxOf(required, 1)
    drawArc(
        ink,
        startAngle = -90f + (book + (1 - STROKE_SHARE) / 2) * share,
        sweepAngle = STROKE_SHARE * share * filled,
        useCenter = false,
        alpha = alpha,
        style = Stroke(strokeWidth.toPx(), cap = StrokeCap.Round),
    )
}

@Composable
private fun Count(drawn: Int, required: Int) {
    // Drawn to the ring's size, whatever the text size: the page beside it says the same in words.
    val density = LocalDensity.current
    val (large, small) = with(density) { 36.dp.toSp() to 14.dp.toSp() }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            "$drawn",
            style = TextStyle(fontSize = large, lineHeight = large, fontWeight = FontWeight.Bold, fontFeatureSettings = "tnum"),
            color = heroInk(),
        )
        Text(L("sur %lld", required), style = TextStyle(fontSize = small, fontWeight = FontWeight.SemiBold), color = heroInk(0.75f))
    }
}

@Preview(showBackground = true)
@Composable
private fun SelectionGoalStackPreview() = PreviewSurface {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        SelectionGoalStack(held = 7, required = 10)
        SelectionGoalStack(held = 1, required = 10)
    }
}

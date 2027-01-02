package com.polyforms.boukin.shared.components.molecules

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.width
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.LocalBackdrop
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.backdropBlur
import com.polyforms.boukin.shared.components.styles.pressEffect
import com.polyforms.boukin.shared.components.styles.reduceMotion

/**
 * Where a bubble stands around the button it points at: under it, above when the screen ends too
 * soon, never closer than 8 dp to a side.
 */
data class DiscoveryTipPlacement(
    val width: Dp,
    val origin: DpOffset,
    /** The arrow's tip, from the bubble's left edge. */
    val arrowX: Dp,
    val isAbove: Boolean,
    /**
     * It fits on neither side of the button, in very large text or a low window: it lies over the
     * page whole, its buttons in reach, no arrow.
     */
    val isAdrift: Boolean,
    /** The button is in sight: scrolled under a bar, it takes its bubble away. */
    val isTargetVisible: Boolean,
) {
    companion object {
        /** From the button to the arrow's tip. */
        private val gap = 4.dp
        private val margin = 8.dp
        private val maxWidth = 312.dp

        /**
         * [target]: the button, in the container's coordinates. [height]: the bubble's own, its arrow
         * included. [top] and [bottom]: what the page's bars cover. [clearBar]: how much of the bar
         * at the top is clear, the button in sight through it.
         */
        fun of(target: DpRect, height: Dp, container: DpSize, top: Dp, bottom: Dp, isInBar: Boolean, clearBar: Dp = 0.dp): DiscoveryTipPlacement {
            val width = minOf(maxWidth, container.width - margin * 2).coerceAtLeast(0.dp)
            val midX = target.left + target.width / 2
            val midY = target.top + target.height / 2
            val x = maxOf(margin, minOf(container.width - width - margin, midX - width / 2))
            val floor = container.height - bottom - margin
            val below = target.bottom + gap
            val above = target.top - gap - height
            val fitsBelow = below + height <= floor
            val isAbove = !fitsBelow && above >= top
            val isAdrift = !fitsBelow && !isAbove
            return DiscoveryTipPlacement(
                width = width,
                origin = DpOffset(x, if (isAdrift) maxOf(top, floor - height) else if (isAbove) above else below),
                arrowX = maxOf(DiscoveryTipShape.radius + 8.dp, minOf(width - DiscoveryTipShape.radius - 8.dp, midX - x)),
                isAbove = isAbove,
                isAdrift = isAdrift,
                isTargetVisible = isInBar || (midY > top - clearBar && midY < container.height - bottom),
            )
        }
    }
}

/**
 * The bubble's outline: a rounded rectangle and its arrow, one shape, so the blur runs through both.
 * The arrow takes the first or last 11 dp of the bounds. [arrowX] null draws none: the bubble points
 * at nothing.
 */
data class DiscoveryTipShape(val arrowX: Dp?, val isAbove: Boolean) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline = with(density) {
        val arrow = arrowHeight.toPx()
        val top = if (isAbove) 0f else arrow
        val rect = Rect(0f, top, size.width, top + (size.height - arrow).coerceAtLeast(0f))
        val corner = minOf(radius.toPx(), rect.height / 2)
        val body = Path().apply { addRoundRect(RoundRect(rect, CornerRadius(corner))) }
        val at = arrowX?.toPx() ?: return@with Outline.Generic(body)
        val base = if (isAbove) rect.bottom else rect.top
        // Into the rectangle by a point, so the two outlines meet.
        val inside = base + (if (isAbove) -1 else 1).dp.toPx()
        val tip = base + if (isAbove) arrow else -arrow
        val pointer = Path().apply {
            moveTo(at - 13.dp.toPx(), inside)
            lineTo(at - 13.dp.toPx(), base)
            cubicTo(at - 7.dp.toPx(), base, at - 4.dp.toPx(), tip, at, tip)
            cubicTo(at + 4.dp.toPx(), tip, at + 7.dp.toPx(), base, at + 13.dp.toPx(), base)
            lineTo(at + 13.dp.toPx(), inside)
            close()
        }
        Outline.Generic(Path().apply { op(body, pointer, PathOperation.Union) })
    }

    companion object {
        val radius = 24.dp
        val arrowHeight = 11.dp
    }
}

enum class DiscoveryTipChoice { UNDERSTOOD, ALERTS }

/**
 * The blurred bubble that shows a feature the first time its button is seen: what it does in a line,
 * and "Compris", which contracts into a circle and ticks itself. Where the feature ends in a
 * notification, "Activer les alertes" leads and "Compris" stands beside it, under it in large text.
 */
@Composable
fun DiscoveryTipBubble(
    tip: DiscoveryTip,
    /** The arrow's tip, from the left edge, and the side it is on. */
    arrowX: Dp?,
    isAbove: Boolean,
    offersAlerts: Boolean,
    /** The button pressed: it ticks itself while the bubble closes. */
    chosen: DiscoveryTipChoice?,
    modifier: Modifier = Modifier,
    onChoice: (DiscoveryTipChoice) -> Unit,
) {
    val colors = Boukin.colors
    val shape = remember(arrowX, isAbove) { DiscoveryTipShape(arrowX, isAbove) }
    val backdrop = LocalBackdrop.current
    // A plain blur, flat on the page: glass would draw a rim and a shadow.
    val veil = when {
        backdrop != null && colors.isDark -> Color(0xB8262628)
        backdrop != null -> Color(0xB8F6F6F6)
        colors.isDark -> Color(0xF52C2C2E)
        else -> Color(0xF5F2F2F7)
    }
    val ground = if (backdrop != null) Modifier.backdropBlur(backdrop, shape) else Modifier
    Column(
        modifier
            .testTag("discovery-tip")
            .then(ground)
            .background(veil, shape)
            // A tap beside the buttons stays on the bubble, off the cover under it.
            .pointerInput(Unit) { detectTapGestures {} }
            .padding(top = if (isAbove) 0.dp else DiscoveryTipShape.arrowHeight, bottom = if (isAbove) DiscoveryTipShape.arrowHeight else 0.dp)
            .padding(start = 12.dp, end = 12.dp, top = 15.dp, bottom = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 4.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(Modifier.width(26.dp), contentAlignment = Alignment.TopCenter) { Icon(Symbol(tip.symbol), null, Modifier.size(24.dp), tint = colors.label) }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(tip.title, style = Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = colors.label)
                Text(tip.message, style = Boukin.type.subheadline, color = colors.label.copy(alpha = 0.82f))
            }
        }
        fun stage(choice: DiscoveryTipChoice) = when (chosen) {
            null -> TipButtonStage.IDLE
            choice -> TipButtonStage.TICKED
            else -> TipButtonStage.GONE
        }
        val understood = @Composable { leads: Boolean, spans: Boolean ->
            TipButton(L("Compris"), leads, spans, stage(DiscoveryTipChoice.UNDERSTOOD), "discovery-tip-understood") { onChoice(DiscoveryTipChoice.UNDERSTOOD) }
        }
        if (offersAlerts) {
            val alerts = @Composable {
                TipButton(L("Activer les alertes"), leads = true, spans = true, stage(DiscoveryTipChoice.ALERTS), "discovery-tip-alerts") { onChoice(DiscoveryTipChoice.ALERTS) }
            }
            SideBySideOrStacked(8.dp, first = { understood(false, false) }, second = { alerts() }, stackedFirst = { understood(false, true) })
        } else {
            understood(true, true)
        }
    }
}

/**
 * [first] beside [second], which takes what is left, when both words hold on one line; else [second]
 * over [stackedFirst], each across the width.
 */
@Composable
private fun SideBySideOrStacked(spacing: Dp, first: @Composable () -> Unit, second: @Composable () -> Unit, stackedFirst: @Composable () -> Unit) {
    SubcomposeLayout(Modifier.fillMaxWidth()) { constraints ->
        val gap = spacing.roundToPx()
        val width = constraints.maxWidth
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val leading = subcompose("first", first).first()
        val trailing = subcompose("second", second).first()
        val leadingWidth = leading.maxIntrinsicWidth(loose.maxHeight)
        if (leadingWidth + gap + trailing.maxIntrinsicWidth(loose.maxHeight) <= width) {
            val left = leading.measure(loose)
            val right = trailing.measure(loose.copy(minWidth = width - gap - left.width, maxWidth = width - gap - left.width))
            val height = maxOf(left.height, right.height)
            layout(width, height) {
                left.placeRelative(0, (height - left.height) / 2)
                right.placeRelative(left.width + gap, (height - right.height) / 2)
            }
        } else {
            val over = trailing.measure(loose.copy(minWidth = width))
            val under = subcompose("stacked", stackedFirst).first().measure(loose.copy(minWidth = width))
            layout(width, over.height + gap + under.height) {
                over.placeRelative(0, 0)
                under.placeRelative(0, over.height + gap)
            }
        }
    }
}

private enum class TipButtonStage { IDLE, TICKED, GONE }

/**
 * A button lying on the bubble's blur: its own fill, no glass. Pressed, it contracts into a circle in
 * its place and draws its tick. [leads]: the solid one; the other is a veil on the blur.
 */
@Composable
private fun TipButton(title: String, leads: Boolean, spans: Boolean, stage: TipButtonStage, tag: String, onClick: () -> Unit) {
    val colors = Boukin.colors
    val still = reduceMotion()
    val isTicked = stage == TipButtonStage.TICKED
    val isSolid = leads || isTicked
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    // Contracted into a circle; with animations off the tick only fades in.
    val round by animateFloatAsState(if (isTicked && !still) 1f else 0f, tween(320), label = "tipRound")
    val words by animateFloatAsState(if (isTicked) 0f else 1f, tween(160), label = "tipWords")
    val here by animateFloatAsState(if (stage == TipButtonStage.GONE) 0f else 1f, tween(250), label = "tipHere")
    val drawn = remember { Animatable(0f) }
    LaunchedEffect(isTicked) { if (isTicked) drawn.animateTo(1f, tween(240, delayMillis = 170)) else drawn.snapTo(0f) }
    val ink = colors.label.copy(alpha = if (isSolid) 1f else 0.14f)
    val foreground = if (isSolid) colors.background.copy(alpha = 1f) else colors.label
    val fill = remember(ink, round) {
        // The circle its place contracts into, in the middle of the button.
        { size: Size, side: Float ->
            val width = size.width + (side - size.width) * round
            val height = size.height + (side - size.height) * round
            Rect(Offset((size.width - width) / 2, (size.height - height) / 2), Size(width, height))
        }
    }
    Box(
        (if (spans) Modifier.fillMaxWidth() else Modifier)
            .testTag(tag)
            .pressEffect(pressed && stage == TipButtonStage.IDLE, 0.96f)
            .graphicsLayer { alpha = here }
            .heightIn(min = 40.dp)
            .clickable(interaction, null, enabled = stage == TipButtonStage.IDLE, role = Role.Button, onClick = onClick)
            .drawBehind {
                val rect = fill(size, 40.dp.toPx())
                drawRoundRect(ink, rect.topLeft, rect.size, CornerRadius(minOf(rect.width, rect.height) / 2))
                if (drawn.value > 0f) {
                    val unit = 22.dp.toPx() / 24f
                    val corner = Offset(size.width / 2 - 12 * unit, size.height / 2 - 12 * unit)
                    val tick = Path().apply {
                        moveTo(corner.x + 5.5f * unit, corner.y + 12.8f * unit)
                        lineTo(corner.x + 9.8f * unit, corner.y + 17f * unit)
                        lineTo(corner.x + 18.5f * unit, corner.y + 7.6f * unit)
                    }
                    val measure = PathMeasure().apply { setPath(tick, false) }
                    val shown = Path()
                    measure.getSegment(0f, measure.length * drawn.value, shown, true)
                    drawPath(shown, foreground, style = Stroke(2.6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
            }
            .padding(horizontal = 16.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            title,
            style = Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = foreground,
            textAlign = TextAlign.Center,
            modifier = Modifier.graphicsLayer {
                alpha = words
                scaleX = 1f - 0.3f * round
                scaleY = 1f - 0.3f * round
            },
        )
    }
}

@Preview(showBackground = true, heightDp = 1200)
@Composable
private fun DiscoveryTipBubblePreview() = PreviewSurface(dark = true) {
    Column(Modifier.padding(16.dp).width(312.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        DiscoveryTip.entries.forEach { tip -> DiscoveryTipBubble(tip, 230.dp, isAbove = false, offersAlerts = tip.endsInAnAlert, chosen = null) {} }
        DiscoveryTipBubble(DiscoveryTip.SERIES, 156.dp, isAbove = true, offersAlerts = false, chosen = DiscoveryTipChoice.UNDERSTOOD) {}
    }
}

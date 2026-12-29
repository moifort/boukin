package com.polyforms.shiori.shared.components.molecules

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.rememberScrollAwayState

/**
 * The bar of a page that opens on a hero naming it: the bar draws no name, its buttons stay, and its
 * ground is the one of every bar that scrolls away. Clear over the top of the page and while the
 * reader scrolls down; back once they scroll up in dark; in light as soon as the page is off its top.
 *
 * Set on the page's own scroll container, before its `verticalScroll`. A page whose name shows in the
 * bar takes `ScrollAwayBar` instead.
 */
@Composable
fun Modifier.heroBarEdge(page: Color = Shiori.colors.groupedBackground): Modifier {
    val bar = rememberScrollAwayState()
    val shown = animateFloatAsState(if (bar.showsGround(Shiori.colors.isDark)) 1f else 0f, tween(250), label = "heroBarEdge")
    val density = LocalDensity.current
    val status = WindowInsets.statusBars.getTop(density).toFloat()
    val fade = with(density) { 72.dp.toPx() }
    return nestedScroll(bar.connection).drawWithContent {
        drawContent()
        // Read while drawing alone: a call of the bar never recomposes the page.
        val alpha = shown.value
        if (alpha > 0f) {
            val height = status + fade
            val brush = Brush.verticalGradient(
                0f to page,
                (status + fade * 0.7f) / height to page.copy(alpha = 0.85f),
                1f to page.copy(alpha = 0f),
                startY = 0f,
                endY = height,
            )
            drawRect(brush, size = Size(size.width, height), alpha = alpha)
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun HeroBarEdgePreview() = PreviewSurface {
    Column(Modifier.fillMaxSize().heroBarEdge().verticalScroll(rememberScrollState())) {
        repeat(12) { Box(Modifier.fillMaxWidth().height(80.dp).background(Color.Gray.copy(alpha = it / 24f))) }
    }
}

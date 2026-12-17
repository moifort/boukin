package com.polyforms.shiori.features.home.components.organisms

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.background
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.home.GenreInsights
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.color
import com.polyforms.shiori.shared.components.styles.plainClickable
import com.polyforms.shiori.shared.platform.MenuEntries
import com.polyforms.shiori.shared.platform.MenuEntry
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.roundToInt

private val Gold = Color(1f, 0.86f, 0.52f)

/**
 * The genres and subgenres read, placed by the size of their shelf across and their rating up. The
 * first selection is the server's discovery when there is one. The name above opens a menu that
 * keeps every place reachable, two shelves on the same spot included.
 */
@Composable
fun TasteMap(tastes: List<GenreInsights.Taste>, averageRating: Double, gem: GenreInsights.Taste?) {
    var selectedId by remember { mutableStateOf<String?>(null) }
    val selected = tastes.firstOrNull { it.id == selectedId } ?: gem ?: tastes.firstOrNull() ?: return
    var menu by remember { mutableStateOf(false) }
    Column {
        Box {
            Detail(selected, selected == gem, Modifier.plainClickable { menu = true })
            MenuEntries(
                tastes.map { taste -> MenuEntry.Item(taste.label, subtitle = summary(taste), checked = taste == selected) { selectedId = taste.id } },
                menu,
            ) { menu = false }
        }
        BoxWithConstraints(Modifier.fillMaxWidth().height(260.dp)) {
            // The plot runs to the screen's edges, past the section's margins.
            val width = maxWidth + 40.dp
            Box(Modifier.requiredWidth(width).fillMaxSize()) {
                Chart(Plot(tastes, averageRating, width.value), selected, gem, averageRating) { selectedId = it.id }
            }
        }
    }
}

@Composable
private fun tint(taste: GenreInsights.Taste, gem: GenreInsights.Taste?): Color =
    if (taste == gem) Gold else lerp(taste.genre.tint.color(), Color.White, 0.35f)

private fun rating(taste: GenreInsights.Taste): String = String.format(Locale.getDefault(), "%.1f", taste.averageRating)

private fun summary(taste: GenreInsights.Taste): String = L("%lld livres, %@ sur 5", taste.readCount, rating(taste))

@Composable
private fun Detail(taste: GenreInsights.Taste, isGem: Boolean, modifier: Modifier) {
    val accent = tint(taste, if (isGem) taste else null)
    Row(
        modifier.fillMaxWidth().heightIn(min = 75.dp).semantics(mergeDescendants = true) {
            role = Role.DropdownList
            contentDescription = taste.label
            stateDescription = summary(taste)
        },
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (isGem) Icon(Symbol("sparkles"), null, Modifier.size(20.dp), tint = accent)
        Text(taste.label, Modifier.weight(1f, fill = false), style = Shiori.type.title2, color = accent, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Spacer(Modifier.weight(0.01f))
        Text(L("%lld livres", taste.readCount), style = Shiori.type.subheadline.copy(fontWeight = FontWeight.Medium), color = Color.White.copy(alpha = 0.84f), maxLines = 1)
        Text(rating(taste), style = Shiori.type.title3.copy(fontWeight = FontWeight.Bold), color = Color.White, maxLines = 1)
        Icon(Symbol("star.fill"), null, Modifier.size(17.dp), tint = accent)
    }
}

/** The plot's geometry, in dp, for a plot this wide. */
private class Plot(val tastes: List<GenreInsights.Taste>, average: Double, val width: Float) {
    private val counts = tastes.map { it.readCount }.sorted()
    val high = (counts.lastOrNull() ?: 1) + 1
    // The overall average counts books with no place on the map.
    val low = floor(minOf(3.0, average, tastes.minOfOrNull { it.averageRating } ?: 3.0)).toInt()
    val median = if (counts.isEmpty()) 1.0 else (counts[(counts.size - 1) / 2] + counts[counts.size / 2]) / 2.0

    val ticks: List<Int>
        get() {
            val step = maxOf(1, ceil((high - 1).toDouble() / (if (high >= 100) 5 else 8)).toInt())
            return (maxOf(2, step)..high step step).toList()
        }

    fun x(count: Double): Float = 45f + (width - 73f) * ((count - 1) / (high - 1).coerceAtLeast(1)).toFloat()
    fun y(rating: Double): Float = 33f + 164f * ((5 - rating) / (5 - low).coerceAtLeast(1)).toFloat()
    fun point(taste: GenreInsights.Taste) = Offset(x(taste.readCount.toDouble()), y(taste.averageRating))
    fun diameter(taste: GenreInsights.Taste): Float = 14f + 14f * taste.readCount / high
}

/** Each label beside its bubble, wherever it clears the others and the axes; none where nothing does. */
private fun labels(plot: Plot, highlight: GenreInsights.Taste?, measure: (String) -> Size): Map<String, Pair<String, Offset>> {
    val bounds = Rect(38f, 16f, plot.width - 11f, 208f)
    val occupied = plot.tastes.map { taste ->
        val center = plot.point(taste)
        val radius = plot.diameter(taste) * 0.59f + 5f
        Rect(center.x - radius, center.y - radius, center.x + radius, center.y + radius)
    }.toMutableList()
    val placed = mutableMapOf<String, Pair<String, Offset>>()
    for (taste in plot.tastes.sortedByDescending { it.readCount }) {
        val name = if (taste == highlight) L("Pépite") else taste.label
        val size = measure(name)
        val center = plot.point(taste)
        val radius = plot.diameter(taste) * 0.59f + 9f
        val dx = size.width / 2 + radius
        val dy = size.height / 2 + radius
        val placements = listOf(dx to 0f, -dx to 0f, dx to -5f, -dx to -5f, dx to 5f, -dx to 5f, 0f to dy, 0f to -dy)
        for ((ox, oy) in placements) {
            val anchor = Offset(center.x + ox, center.y + oy)
            val rect = Rect(anchor.x - size.width / 2, anchor.y - size.height / 2, anchor.x + size.width / 2, anchor.y + size.height / 2)
            val inside = rect.left >= bounds.left && rect.top >= bounds.top && rect.right <= bounds.right && rect.bottom <= bounds.bottom
            if (inside && occupied.none { it.overlaps(rect) }) {
                occupied += rect.inflate(1f)
                placed[taste.id] = name to anchor
                break
            }
        }
    }
    return placed
}

@Composable
private fun Chart(plot: Plot, picked: GenreInsights.Taste, gem: GenreInsights.Taste?, average: Double, onSelect: (GenreInsights.Taste) -> Unit) {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val labelStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    val axisStyle = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium, color = Color.White.copy(alpha = 0.65f))
    val placed = remember(plot.tastes, plot.width, picked == gem) {
        labels(plot, if (picked == gem) picked else null) { text ->
            val layout = measurer.measure(text, labelStyle)
            with(density) { Size(layout.size.width.toDp().value, layout.size.height.toDp().value) }
        }
    }
    val tints = plot.tastes.associate { it.id to tint(it, gem) }
    val focus = plot.point(picked)
    val accent = tints.getValue(picked.id)
    Box(Modifier.fillMaxSize()) {
        Canvas(Modifier.fillMaxSize()) {
            val d = density.density
            fun p(o: Offset) = Offset(o.x * d, o.y * d)
            // The glow around the place picked.
            drawOval(
                Brush.radialGradient(listOf(accent.copy(alpha = 0.12f), Color.Transparent), p(focus), 140f * d),
                topLeft = Offset((focus.x - 145f) * d, (focus.y - 122.5f) * d),
                size = Size(290f * d, 245f * d),
            )
            axes(plot, average, axisStyle, measurer, d)
            if (picked == gem) {
                drawLine(
                    accent.copy(alpha = 0.8f), Offset(focus.x * d, -4f * d), Offset(focus.x * d, (focus.y - 21f) * d), 1.4f * d,
                    cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(2f * d, 4f * d)),
                )
            }
            plot.tastes.sortedBy { it == picked }.forEach { taste ->
                bubble(p(plot.point(taste)), plot.diameter(taste) * d, tints.getValue(taste.id), taste == picked, d)
            }
            placed.forEach { (id, label) ->
                val taste = plot.tastes.first { it.id == id }
                val layout = measurer.measure(label.first, labelStyle.copy(color = if (taste == picked) tints.getValue(taste.id) else Color.White))
                drawText(layout, topLeft = Offset(label.second.x * d - layout.size.width / 2, label.second.y * d - layout.size.height / 2))
            }
        }
        // A 44 dp target on each bubble, read out with its figures.
        plot.tastes.forEach { taste ->
            val at = plot.point(taste)
            Box(
                Modifier
                    .offset { IntOffset(((at.x - 22f) * density.density).roundToInt(), ((at.y - 22f) * density.density).roundToInt()) }
                    .size(44.dp)
                    .plainClickable { onSelect(taste) }
                    .semantics {
                        contentDescription = if (taste == gem) L("Pépite, %@", taste.label) else taste.label
                        stateDescription = summary(taste)
                        selected = taste == picked
                    },
            )
        }
    }
}

private fun DrawScope.axes(plot: Plot, average: Double, style: TextStyle, measurer: androidx.compose.ui.text.TextMeasurer, d: Float) {
    val dash = PathEffect.dashPathEffect(floatArrayOf(3f * d, 4f * d))
    val rule = Color.White.copy(alpha = 0.16f)
    fun line(from: Offset, to: Offset, alpha: Float = 1f) =
        drawLine(rule.copy(alpha = rule.alpha * alpha), Offset(from.x * d, from.y * d), Offset(to.x * d, to.y * d), d, pathEffect = dash)
    fun text(value: String, center: Offset) {
        val layout = measurer.measure(value, style)
        drawText(layout, topLeft = Offset(center.x * d - layout.size.width / 2, center.y * d - layout.size.height / 2))
    }
    val note = measurer.measure(L("Note"), style)
    drawText(note, topLeft = Offset(20f * d, 0f))
    val read = measurer.measure(L("Livres lus"), style)
    drawText(read, topLeft = Offset(size.width - 20f * d - read.size.width, size.height - read.size.height))
    for (value in plot.low..5) {
        val y = plot.y(value.toDouble())
        text(value.toString(), Offset(25f, y))
        line(Offset(45f, y), Offset(plot.width - 20f, y))
    }
    plot.ticks.forEach { count -> text(compact(count), Offset(plot.x(count.toDouble()), 222f)) }
    val averageY = plot.y(average)
    line(Offset(45f, averageY), Offset(plot.width - 20f, averageY), 0.9f)
    val middle = plot.x(plot.median)
    line(Offset(middle, 21f), Offset(middle, 207f))
}

private fun compact(count: Int): String =
    if (count >= 1000) String.format(Locale.getDefault(), "%.1fk", count / 1000.0).replace(".0k", "k").replace(",0k", "k") else count.toString()

private fun DrawScope.bubble(center: Offset, size: Float, tint: Color, active: Boolean, d: Float) {
    val radius = size / 2 * if (active) 1.18f else 1f
    drawCircle(tint.copy(alpha = 0.35f), radius + 5f * d, center)
    drawCircle(Brush.radialGradient(listOf(tint.copy(alpha = 0.42f), tint), center, radius * 1.24f), radius, center)
    drawCircle(Color.White.copy(alpha = 0.6f), radius - 0.5f * d, center, style = Stroke(d))
    drawOval(
        Color.White.copy(alpha = 0.8f),
        topLeft = Offset(center.x - radius * 0.24f - radius * 0.36f, center.y - radius * 0.64f - radius * 0.14f),
        size = Size(radius * 0.72f, radius * 0.28f),
    )
    drawOval(
        Color.White.copy(alpha = 0.55f),
        topLeft = Offset(center.x - radius * 0.55f, center.y + radius * 0.64f - radius * 0.22f),
        size = Size(radius * 1.1f, radius * 0.44f),
    )
    if (active) drawCircle(tint, radius + 4f * d, center, style = Stroke(1.5f * d))
}

@Preview(showBackground = true)
@Composable
private fun TasteMapPreview() = PreviewSurface(dark = true) {
    val insights = DebugFixtures.genreInsights
    Box(Modifier.background(Color.Black).padding(horizontal = 20.dp)) {
        TasteMap(insights.tastes, insights.averageRating ?: 4.0, insights.gem)
    }
}

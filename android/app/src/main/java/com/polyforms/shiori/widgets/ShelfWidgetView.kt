package com.polyforms.shiori.widgets

import android.content.Context
import android.graphics.Bitmap
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.*
import androidx.glance.appwidget.*
import androidx.glance.layout.*
import androidx.glance.material3.ColorProviders
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.L
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import java.time.Instant

internal data class ShelfEntry(
    val kind: ShelfKind,
    val shelf: WidgetShelf?,
    val images: Map<String, Bitmap>,
    val now: Instant,
)

internal fun ShelfKind.widget(): GlanceAppWidget = when (this) {
    ShelfKind.READING -> ReadingWidget()
    ShelfKind.PILE -> PileWidget()
    ShelfKind.AUDIO -> AudioWidget()
    ShelfKind.RELEASES -> ReleaseWidget()
    ShelfKind.STATISTICS -> StatisticsWidget()
    ShelfKind.OVERVIEW -> OverviewWidget()
}

// updateAll starts inactive widgets. A running Glance session also needs an observable source.
private val revisions = ShelfKind.entries.associateWith { MutableStateFlow(0L) }

internal suspend fun reloadWidgets(vararg kinds: ShelfKind) {
    for (kind in kinds.toList().ifEmpty { ShelfKind.entries }) {
        revisions.getValue(kind).update { it + 1 }
        kind.widget().updateAll(AppContext.get())
    }
}

abstract class ShelfWidget(private val kind: ShelfKind) : GlanceAppWidget() {
    override val sizeMode = if (kind == ShelfKind.OVERVIEW) SizeMode.Single else SizeMode.Responsive(
        setOf(DpSize(132.dp, 132.dp), DpSize(268.dp, 132.dp)),
    )

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val revision = revisions.getValue(kind)
        val start = revision.value
        val initial = WidgetFiles.entry(kind)
        val entries = revision.map { if (it == start) initial else WidgetFiles.entry(kind) }
        provideContent {
            val entry = entries.collectAsState(initial).value
            ShelfWidgetView(entry, currentState(secondStyle) == true, currentState(selectedBook))
        }
    }
}

private val palette = ColorProviders(darkColorScheme(surface = Color(0xFF1C1C1E)))
internal val muted = Color(0xFFCDCDD3)
internal val pink = Color(0xFFFF628A)
internal val mint = Color(0xFF67E7D7)

@Composable
internal fun ShelfWidgetView(entry: ShelfEntry, second: Boolean, selected: String? = null) {
    val wide = LocalSize.current.width >= 268.dp
    val shelf = entry.shelf
    GlanceTheme(colors = palette) {
        Box(GlanceModifier.fillMaxSize().appWidgetBackground().cornerRadius(24.dp).background(GlanceTheme.colors.surface)) {
            if (shelf == null) {
                EmptyShelf(L("Ouvrez Boukin pour retrouver vos livres."))
            } else {
                val reading = shelf.reading.firstOrNull { it.id == selected } ?: shelf.reading.firstOrNull()
                when (entry.kind) {
                    ShelfKind.READING -> if (reading != null) {
                        ReadingCard(entry, reading, wide, second)
                    } else EmptyShelf(L("Aucune lecture en cours"))
                    ShelfKind.AUDIO -> if (shelf.audio != null) {
                        AudioCard(entry, shelf.audio, wide, second)
                    } else EmptyShelf(L("Aucune écoute en cours"))
                    ShelfKind.PILE -> if (shelf.pile.isEmpty()) EmptyShelf(L("La pile est vide"), "pile")
                        else PileCard(entry, shelf, wide, second)
                    ShelfKind.RELEASES -> if (shelf.releases.isEmpty()) EmptyShelf(L("Aucune sortie datée"))
                        else ReleaseCard(entry, shelf.releases, wide, second)
                    ShelfKind.STATISTICS -> StatisticsCard(entry, shelf, wide, second)
                    ShelfKind.OVERVIEW -> if (second) DiscoveryCard(entry, shelf.discoveries)
                        else OverviewCard(entry, shelf, reading)
                }
            }
        }
    }
}

@Composable
internal fun Label(
    value: String,
    size: Int = 13,
    color: Color = Color.White,
    modifier: GlanceModifier = GlanceModifier,
    lines: Int = 1,
    centered: Boolean = false,
    bold: Boolean = true,
) {
    Text(
        value, modifier,
        style = TextStyle(
            color = ColorProvider(color), fontSize = size.sp,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
            textAlign = if (centered) TextAlign.Center else TextAlign.Start,
        ),
        maxLines = lines,
    )
}

@Composable
internal fun EmptyShelf(message: String, destination: String = "home") {
    Column(GlanceModifier.fillMaxSize().open(destination).padding(10.dp), Alignment.CenterVertically, Alignment.CenterHorizontally) {
        Label("▤", 24, muted)
        Label(message, lines = 4, centered = true)
    }
}

@Composable
internal fun Cover(entry: ShelfEntry, book: WidgetBook, modifier: GlanceModifier, backdrop: Boolean = false) {
    val bitmap = entry.images[book.id]
    val frame = if (backdrop) modifier else modifier.cornerRadius(5.dp)
    if (bitmap == null) {
        Box(frame.background(Color(0xFF393962)).padding(4.dp)) {
            if (!backdrop) Label(book.title, 10, lines = 3)
        }
    } else {
        Image(ImageProvider(bitmap), book.title, frame, ContentScale.Crop)
    }
}

@Composable
internal fun Meter(fraction: Float) {
    LinearProgressIndicator(
        fraction.coerceIn(0f, 1f), GlanceModifier.fillMaxWidth().height(6.dp),
        ColorProvider(Color.White), ColorProvider(Color(0x55FFFFFF)),
    )
}

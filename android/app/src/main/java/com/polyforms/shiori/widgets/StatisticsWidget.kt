package com.polyforms.shiori.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.*
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.grouped
import java.text.DateFormatSymbols

class StatisticsWidget : ShelfWidget(ShelfKind.STATISTICS)
class StatisticsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = StatisticsWidget()
}

@Composable
internal fun StatisticsCard(entry: ShelfEntry, shelf: WidgetShelf, wide: Boolean, second: Boolean) {
    val year = shelf.year.toString()
    Column(GlanceModifier.fillMaxSize().open("statistics").padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
        when {
            wide -> {
                Label(L("Mes lectures de %@", year), 15)
                Row(GlanceModifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column(GlanceModifier.defaultWeight()) {
                        Label(shelf.read.grouped(), 22, pink)
                        Label(L("livres lus"), 11)
                    }
                    Column(GlanceModifier.defaultWeight()) {
                        Label(shelf.pages.grouped(), 22, Color(0xFF52DD80))
                        Label(L("pages"), 11)
                    }
                    Column(GlanceModifier.defaultWeight()) {
                        Label(shelf.hours.grouped() + " h", 22, mint)
                        Label(L("écoutées"), 11)
                    }
                }
                if (shelf.finished.isNotEmpty()) MosaicRow(entry, shelf.finished, 10, GlanceModifier.defaultWeight())
            }
            second -> {
                if (shelf.finished.isEmpty()) {
                    Label("▤", 32, muted, GlanceModifier.fillMaxWidth(), centered = true)
                } else repeat(3) { row ->
                    MosaicRow(entry, shelf.finished.drop(row * 6), 6, GlanceModifier.defaultWeight())
                }
                Label(L("%lld livres en %@", shelf.read, year), 12, modifier = GlanceModifier.fillMaxWidth(), centered = true)
            }
            else -> {
                Label(L("Livres lus"), 13, pink)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Label(shelf.read.grouped(), 34)
                    Label(L("en %@", year), 11, muted, GlanceModifier.padding(start = 5.dp))
                }
                if (shelf.months.isNotEmpty() || shelf.read == 0) Bars(shelf.months)
            }
        }
    }
}

@Composable
private fun MosaicRow(entry: ShelfEntry, books: List<WidgetBook>, count: Int, modifier: GlanceModifier) {
    Row(modifier.fillMaxWidth()) {
        repeat(count) { index ->
            Box(GlanceModifier.defaultWeight().fillMaxHeight().padding(1.dp)) {
                val book = books.getOrNull(index)
                if (book == null) Spacer(GlanceModifier.fillMaxSize().background(Color(0x22FFFFFF)))
                else Cover(entry, book, GlanceModifier.fillMaxSize())
            }
        }
    }
}

@Composable
private fun Bars(months: List<Int>) {
    val peak = maxOf(1, months.maxOrNull() ?: 0)
    val names = DateFormatSymbols.getInstance().months
    // Glance rows hold at most ten children.
    Row(GlanceModifier.fillMaxWidth().height(44.dp)) {
        repeat(2) { half ->
            Row(GlanceModifier.defaultWeight().fillMaxHeight()) {
                repeat(6) { column ->
                    val index = half * 6 + column
                    val value = months.getOrNull(index) ?: 0
                    Box(GlanceModifier.defaultWeight().fillMaxHeight().padding(horizontal = 1.dp)
                        .semantics { contentDescription = names[index] + " " + value }, contentAlignment = Alignment.BottomCenter) {
                        Spacer(GlanceModifier.fillMaxSize().cornerRadius(4.dp).background(Color(0x33FFFFFF)))
                        if (value > 0) Spacer(GlanceModifier.fillMaxWidth().height((44f * value / peak).dp).cornerRadius(4.dp).background(pink))
                    }
                }
            }
        }
    }
}

package com.polyforms.shiori.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.background
import androidx.glance.layout.*
import com.polyforms.shiori.shared.L

class OverviewWidget : ShelfWidget(ShelfKind.OVERVIEW)
class OverviewWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = OverviewWidget()
}

@Composable
internal fun OverviewCard(entry: ShelfEntry, shelf: WidgetShelf, reading: WidgetBook?) {
    Column(GlanceModifier.fillMaxSize()) {
        Box(GlanceModifier.fillMaxWidth().defaultWeight()) {
            if (shelf.audio != null) AudioCard(entry, shelf.audio, wide = true)
            else if (reading != null) ReadingCard(entry, reading, wide = true, overview = true)
            else EmptyShelf(L("Aucune lecture en cours"))
        }
        Box(GlanceModifier.fillMaxWidth().defaultWeight()) {
            PileCard(entry, shelf, wide = true, second = false, overview = true)
        }
    }
}

@Composable
internal fun DiscoveryCard(entry: ShelfEntry, books: List<WidgetBook>) {
    val choice = books.firstOrNull() ?: return EmptyShelf(L("Aucune découverte ce mois-ci"))
    val frame = GlanceModifier.fillMaxSize()
    Box(frame.open("discovery", choice)) {
        Cover(entry, choice, frame, backdrop = true)
        Column(frame.background(Color(0xCB10101A)).padding(14.dp)) {
            Label(L("Découverte du mois"), 16)
            Row(GlanceModifier.fillMaxWidth().defaultWeight().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Cover(entry, choice, GlanceModifier.width(92.dp).fillMaxHeight())
                Column(GlanceModifier.defaultWeight().padding(start = 12.dp)) {
                    Label(choice.title, 17, lines = 3)
                    Label(choice.subtitle, 12, muted, lines = 2)
                    choice.reason?.let { Label(it, 12, modifier = GlanceModifier.padding(top = 5.dp), lines = 5, bold = false) }
                }
            }
            if (books.size > 1) {
                Row(GlanceModifier.fillMaxWidth().height(72.dp), verticalAlignment = Alignment.CenterVertically) {
                    Label(L("Aussi ce mois-ci"), modifier = GlanceModifier.width(72.dp), lines = 3)
                    Box(GlanceModifier.defaultWeight()) { BookRow(entry, books.drop(1), "discovery") }
                }
            }
        }
    }
}

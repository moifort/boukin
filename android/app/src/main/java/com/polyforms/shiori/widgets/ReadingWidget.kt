package com.polyforms.shiori.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.*
import com.polyforms.shiori.shared.L

class ReadingWidget : ShelfWidget(ShelfKind.READING)
class ReadingWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ReadingWidget()
}

@Composable
internal fun ReadingCard(entry: ShelfEntry, book: WidgetBook, wide: Boolean, second: Boolean, overview: Boolean = false) {
    val percent = book.percent
    val page = when {
        book.page == null -> if (overview) L("Progression") else L("En cours")
        book.pages != null && wide -> L("Page %lld sur %lld", book.page, book.pages)
        else -> L("Page %lld", book.page)
    }
    val frame = GlanceModifier.fillMaxSize()
    Box(frame.open(if (overview) "progress" else "book", book), contentAlignment = Alignment.BottomStart) {
        Cover(entry, book, frame, backdrop = true)
        if (!wide && second) {
            Column(frame.background(Color(0xB0000000)).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Cover(entry, book, GlanceModifier.width(64.dp).defaultWeight())
                Label(page, 12)
            }
        } else if (!wide) {
            Column(GlanceModifier.fillMaxWidth().background(Color(0xB8000000)).padding(10.dp)) {
                if (percent == null) Label(book.title, 15, lines = 2) else Label(L("%lld %%", percent), 30)
                val left = if (book.pages != null && book.page != null) book.pages - book.page else 0
                Label(if (left > 0) L("%lld pages restantes", left) else page, 11)
                if (percent != null) Meter(percent / 100f)
            }
        } else {
            Row(frame.background(Color(0xC4000000)).padding(if (overview) 12.dp else 0.dp)) {
                Cover(entry, book, GlanceModifier.width(84.dp).fillMaxHeight())
                Column(GlanceModifier.defaultWeight().fillMaxHeight().padding(10.dp)) {
                    if (overview) Label(L("En cours"), 11, muted)
                    else Label(book.subtitle, 11, muted)
                    Label(book.title, 16, lines = 2)
                    if (overview) Label(book.subtitle, 12, muted)
                    Spacer(GlanceModifier.defaultWeight())
                    Row(GlanceModifier.fillMaxWidth()) {
                        Label(page, 11, modifier = GlanceModifier.defaultWeight())
                        if (percent != null) Label(L("%lld %%", percent), 11)
                    }
                    if (percent != null) Meter(percent / 100f)
                    if (!overview) {
                        Spacer(GlanceModifier.height(5.dp))
                        Label(L("Progression"), 12, Color.Black, GlanceModifier.fillMaxWidth().cornerRadius(16.dp)
                            .background(Color.White).open("progress", book).padding(vertical = 5.dp), centered = true)
                    }
                }
            }
        }
    }
}

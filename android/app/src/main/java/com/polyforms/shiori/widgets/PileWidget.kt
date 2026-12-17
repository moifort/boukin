package com.polyforms.shiori.widgets

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.*
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import com.polyforms.shiori.shared.L

class PileWidget : ShelfWidget(ShelfKind.PILE)
class PileWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = PileWidget()
}

@Composable
internal fun PileCard(entry: ShelfEntry, shelf: WidgetShelf, wide: Boolean, second: Boolean, overview: Boolean = false) {
    val books = shelf.pile
    val frame = GlanceModifier.fillMaxSize().open("pile")
    if (wide) {
        Column(frame.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Label(L("Pile à lire"), 15, modifier = GlanceModifier.defaultWeight())
                if (!overview) Label(L("%lld livres", shelf.pileCount), 12, muted)
                if (books.size > 1) ShuffleButton()
            }
            if (books.isEmpty()) EmptyShelf(L("La pile est vide"), "pile")
            else BookRow(entry, books, "book")
        }
    } else if (second) {
        val first = books.first()
        Box(frame) {
            Cover(entry, first, GlanceModifier.fillMaxSize(), backdrop = true)
            Column(GlanceModifier.fillMaxSize().background(Color(0xBB000000)).padding(10.dp)) {
                Row(GlanceModifier.fillMaxWidth().defaultWeight()) {
                    Cover(entry, first, GlanceModifier.width(52.dp).fillMaxHeight().open("book", first))
                    Spacer(GlanceModifier.defaultWeight())
                    if (books.size > 1) ShuffleButton()
                }
                Label(first.title, lines = 2)
                Label(first.subtitle, 11, muted)
            }
        }
    } else {
        Column(frame.background(Color(0xFF37281F)).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            val fan = remember(entry) { fan(entry, books.take(3)) }
            Image(ImageProvider(fan), books.take(3).joinToString { it.title }, GlanceModifier.fillMaxWidth().defaultWeight())
            Label(L("%lld à lire", shelf.pileCount), 14, Color(0xFFFFB45C))
        }
    }
}

/** RemoteViews cannot rotate children. Draw the three overlapping covers as one thumbnail. */
private fun fan(entry: ShelfEntry, books: List<WidgetBook>): Bitmap {
    val bitmap = Bitmap.createBitmap(340, 250, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    for (index in books.indices.reversed()) {
        val side = listOf(0, -1, 1)[index]
        canvas.save()
        canvas.translate(170f + side * 67, if (side == 0) 115f else 125f)
        canvas.rotate(side * 13f)
        val rect = RectF(-68f, -105f, 68f, 105f)
        paint.color = 0xff49476b.toInt()
        canvas.drawRoundRect(rect, 7f, 7f, paint)
        val book = books[index]
        val cover = entry.images[book.id]
        if (cover != null) canvas.drawBitmap(cover, null, rect, paint)
        else {
            paint.color = android.graphics.Color.WHITE
            paint.textSize = 17f
            canvas.drawText(book.title.take(12), -60f, -70f, paint)
        }
        canvas.restore()
    }
    return bitmap
}

@Composable
private fun ShuffleButton() {
    Box(GlanceModifier.size(34.dp).cornerRadius(17.dp).background(Color(0x33FFFFFF))
        .semantics { contentDescription = L("Mélanger la pile") }.clickable(actionRunCallback<ShufflePile>()),
        contentAlignment = Alignment.Center) {
        Label("⤨", 21)
    }
}

@Composable
internal fun BookRow(entry: ShelfEntry, books: List<WidgetBook>, destination: String) {
    Row(GlanceModifier.fillMaxSize()) {
        repeat(4) { index ->
            val book = books.getOrNull(index)
            val slot = GlanceModifier.defaultWeight().fillMaxHeight().padding(3.dp)
            if (book == null) Spacer(slot) else Cover(entry, book, slot.open(destination, book))
        }
    }
}

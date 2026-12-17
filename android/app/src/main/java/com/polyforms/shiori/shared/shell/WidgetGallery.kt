package com.polyforms.shiori.shared.shell

import android.graphics.BitmapFactory
import android.widget.FrameLayout
import android.widget.RemoteViews
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.glance.appwidget.ExperimentalGlanceRemoteViewsApi
import androidx.glance.appwidget.GlanceRemoteViews
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.widgets.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate

/** Render the actual Glance layouts with debug-only artwork, without touching the reader's files. */
@Composable
fun WidgetGallery(page: String) {
    val context = LocalContext.current
    val sample by produceState<ShelfEntry?>(null) {
        value = withContext(Dispatchers.IO) {
            val today = LocalDate.now()
            val dune = WidgetBook("dune", "Dune", "Frank Herbert", 412, 664)
            val recording = WidgetBook("hyperion-audio-03", "Endymion", "Dan Simmons", asin = "sample")
            val choice = WidgetBook("dernier-meurtre", "Dernier meurtre au bout du monde", "Stuart Turton",
                reason = L("Une île, un meurtre et 107 heures pour sauver les derniers humains."))
            val pile = listOf(choice, WidgetBook("trois-corps", "Le Problème à trois corps", "Liu Cixin"),
                WidgetBook("fr-peste", "La Peste"), WidgetBook("sf-solaris", "Solaris"))
            val releases = listOf(
                WidgetBook("frieren-14", "Frieren", L("Tome 14"), date = today.plusDays(3).toString()),
                WidgetBook("dcc-06", "Dungeon Crawler Carl", L("Tome 6"), date = today.plusDays(6).toString()),
                WidgetBook("one-piece-114", "One Piece", L("Tome 114"), date = today.plusDays(22).toString()),
            )
            val discoveries = listOf(choice, WidgetBook("nom-du-vent", "Le Nom du vent"),
                WidgetBook("foret-sombre", "La Forêt sombre"), WidgetBook("demain-et-demain", "Demain, et demain, et demain"), pile.last())
            val books = pile + releases + discoveries + dune + recording + pile
            val images = books.distinctBy { it.id }.associate { book ->
                book.id to context.assets.open("widget-samples/" + book.id + ".jpg").use { requireNotNull(BitmapFactory.decodeStream(it)) }
            }
            val shelf = WidgetShelf(
                reading = if (page == "widgets-audio" || page == "widgets-stats") emptyList() else listOf(dune),
                audio = if (page == "widgets-audio" || page == "widgets-stats") {
                    WidgetAudio(recording, elapsed = 36180.0, duration = 78600.0)
                } else null,
                pile = pile, pileCount = 18, releases = releases, discoveries = discoveries, finished = books,
                year = today.year, read = 57, pages = 18240, hours = 40, months = listOf(3, 5, 4, 7, 2, 4, 5, 8, 4, 6, 5, 4),
            )
            ShelfEntry(ShelfKind.READING, shelf, images, Instant.now())
        }
    }
    val entry = sample ?: return
    Column(Modifier.fillMaxSize().systemBarsPadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        when (page) {
            "widgets-reading" -> {
                Family(entry, L("Lecture en cours"))
                Family(entry.copy(kind = ShelfKind.PILE), L("Pile à lire"))
            }
            "widgets-audio" -> {
                Family(entry, L("Lecture en cours"))
                Family(entry.copy(kind = ShelfKind.RELEASES), L("Prochaines sorties"))
            }
            "widgets-stats" -> {
                Family(entry.copy(kind = ShelfKind.STATISTICS), L("Bilan de lecture"))
                Card(entry.copy(kind = ShelfKind.OVERVIEW), Modifier.fillMaxWidth().height(324.dp))
            }
            else -> for (second in listOf(false, true)) {
                Card(entry.copy(kind = ShelfKind.OVERVIEW), Modifier.fillMaxWidth().height(324.dp), second)
            }
        }
    }
}

@Composable
private fun Family(entry: ShelfEntry, title: String) {
    Text(title)
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(entry, Modifier.weight(1f).height(154.dp))
        if (entry.kind != ShelfKind.READING) Card(entry, Modifier.weight(1f).height(154.dp), second = true)
        else Box(Modifier.weight(1f).height(154.dp), contentAlignment = androidx.compose.ui.Alignment.Center) {
            Text(if (entry.shelf?.audio == null) L("Livre") else L("Livre audio"))
        }
    }
    Card(entry, Modifier.fillMaxWidth().height(154.dp))
}

@OptIn(ExperimentalGlanceRemoteViewsApi::class)
@Composable
private fun Card(entry: ShelfEntry, modifier: Modifier, second: Boolean = false) {
    val context = LocalContext.current
    BoxWithConstraints(modifier.clip(RoundedCornerShape(24.dp))) {
        val size = DpSize(maxWidth, maxHeight)
        val views by produceState<RemoteViews?>(null, entry, size, second) {
            value = GlanceRemoteViews().compose(context, size) { ShelfWidgetView(entry, second) }.remoteViews
        }
        views?.let { remote ->
            AndroidView(
                factory = { context -> object : FrameLayout(context) {
                    override fun onInterceptTouchEvent(event: android.view.MotionEvent) = true
                } }, modifier = Modifier.fillMaxSize(),
                update = { host ->
                    host.removeAllViews()
                    host.addView(remote.apply(context, host))
                    host.descendantFocusability = android.view.ViewGroup.FOCUS_BLOCK_DESCENDANTS
                },
            )
        }
    }
}

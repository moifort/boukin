package com.polyforms.shiori.widgets

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.*
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import com.polyforms.shiori.shared.L

class AudioWidget : ShelfWidget(ShelfKind.AUDIO)
class AudioWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = AudioWidget()
}

@Composable
internal fun AudioCard(entry: ShelfEntry, audio: WidgetAudio, wide: Boolean, second: Boolean) {
    val book = audio.book
    val delta = if (audio.playing) (entry.now.toEpochMilli() - audio.updated).coerceAtLeast(0) / 1000.0 else 0.0
    val elapsed = minOf(audio.duration, audio.elapsed + delta)
    val fraction = if (audio.duration > 0) elapsed / audio.duration else 0.0
    val minutes = ((audio.duration - elapsed).coerceAtLeast(0.0) / 60).toInt()
    val remaining = when {
        audio.duration <= 0 -> L("Livre audio")
        minutes < 60 -> L("%lld min restantes", minutes)
        else -> L("%lld h %lld restantes", minutes / 60, minutes % 60)
    }
    val frame = GlanceModifier.fillMaxSize()
    Box(frame.open("audio", book), contentAlignment = Alignment.BottomStart) {
        Cover(entry, book, frame, backdrop = true)
        if (!wide && second) {
            Column(frame.background(Color(0xDB171729)).padding(10.dp)) {
                Label(audio.chapter?.let { L("Chapitre %lld", it) } ?: L("Livre audio"), 12, mint)
                Label(book.title, 14, lines = 2)
                Spacer(GlanceModifier.defaultWeight())
                if (audio.chapterLength > 0) Meter(((audio.chapterElapsed + delta) / audio.chapterLength).toFloat())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Label(remaining, 10, modifier = GlanceModifier.defaultWeight())
                    Control(audio)
                }
            }
        } else if (!wide) {
            Row(GlanceModifier.fillMaxWidth().background(Color(0xBD000000)).padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(GlanceModifier.defaultWeight()) {
                    Label(book.title, 13, lines = 2)
                    Label(remaining, 10)
                }
                Control(audio)
            }
        } else {
            Row(frame.background(Color(0xC4000000)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Cover(entry, book, GlanceModifier.size(100.dp))
                Spacer(GlanceModifier.width(10.dp))
                Column(GlanceModifier.defaultWeight().fillMaxHeight()) {
                    Label(book.title, 16, lines = 2)
                    Label(book.subtitle, 11, muted)
                    Spacer(GlanceModifier.defaultWeight())
                    Row(GlanceModifier.fillMaxWidth()) {
                        Label(remaining, 10, modifier = GlanceModifier.defaultWeight())
                        if (audio.duration > 0) Label(L("%lld %%", (fraction * 100).toInt()), 10)
                    }
                    Meter(fraction.toFloat())
                    Spacer(GlanceModifier.defaultWeight())
                    if (book.asin != null) {
                        Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Control(audio, -30)
                            Spacer(GlanceModifier.defaultWeight())
                            Control(audio)
                            Spacer(GlanceModifier.defaultWeight())
                            Control(audio, 30)
                        }
                    } else Label(L("Livre audio"), 12)
                }
            }
        }
    }
}

@Composable
private fun Control(audio: WidgetAudio, seconds: Int = 0) {
    val asin = audio.book.asin ?: return
    val (icon, description) = when {
        seconds < 0 -> "↶30" to L("Reculer de 30 secondes")
        seconds > 0 -> "30↷" to L("Avancer de 30 secondes")
        audio.playing -> "Ⅱ" to L("Pause")
        else -> "▶" to L("Lecture")
    }
    val toggle = seconds == 0
    val modifier = GlanceModifier.size(36.dp).cornerRadius(18.dp)
        .background(if (toggle) Color.White else Color.Transparent)
        .semantics { contentDescription = description }.clickable(playback(asin, seconds))
    Box(modifier, contentAlignment = Alignment.Center) {
        Label(icon, if (toggle) 17 else 13, if (toggle) Color.Black else Color.White)
    }
}

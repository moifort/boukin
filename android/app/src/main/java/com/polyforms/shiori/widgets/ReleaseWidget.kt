package com.polyforms.shiori.widgets

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.background
import androidx.glance.layout.*
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.polyforms.shiori.shared.L
import java.time.Duration
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import java.util.concurrent.TimeUnit

class ReleaseWidget : ShelfWidget(ShelfKind.RELEASES)
class ReleaseWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ReleaseWidget()

    override fun onEnabled(context: Context) {
        ReleaseMidnight.schedule(context)
    }
}

/** One local midnight at a time, including on days with a clock change. */
class ReleaseMidnight(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
    override suspend fun doWork(): Result {
        if (GlanceAppWidgetManager(applicationContext).getGlanceIds(ReleaseWidget::class.java).isNotEmpty()) {
            reloadWidgets(ShelfKind.RELEASES)
            schedule(applicationContext)
        }
        return Result.success()
    }

    companion object {
        fun schedule(context: Context) {
            val now = ZonedDateTime.now()
            val next = now.toLocalDate().plusDays(1).atStartOfDay(now.zone)
            val work = OneTimeWorkRequest.Builder(ReleaseMidnight::class.java)
                .setInitialDelay(Duration.between(now, next).toMillis(), TimeUnit.MILLISECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("releases-" + next.toLocalDate(), ExistingWorkPolicy.KEEP, work)
        }
    }
}

@Composable
internal fun ReleaseCard(entry: ShelfEntry, books: List<WidgetBook>, wide: Boolean, second: Boolean) {
    val first = books.first()
    val today = entry.now.atZone(ZoneId.systemDefault()).toLocalDate()
    val date = LocalDate.parse(requireNotNull(first.date))
    val days = ChronoUnit.DAYS.between(today, date)
    val countdown = when (days) {
        0L -> L("Aujourd’hui")
        1L -> L("Demain")
        else -> L("Dans %lld jours", days)
    }
    val frame = GlanceModifier.fillMaxSize().open("release", first)
    when {
        wide -> Column(frame.padding(horizontal = 10.dp, vertical = 6.dp)) {
            books.take(3).forEach { book ->
                val day = LocalDate.parse(requireNotNull(book.date))
                Row(GlanceModifier.fillMaxWidth().defaultWeight().open("release", book), verticalAlignment = Alignment.CenterVertically) {
                    Column(GlanceModifier.width(40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Label(day.format(DateTimeFormatter.ofPattern("MMM")).uppercase(Locale.getDefault()), 10, pink)
                        Label(day.dayOfMonth.toString(), 15)
                    }
                    Cover(entry, book, GlanceModifier.size(24.dp, 35.dp))
                    Column(GlanceModifier.defaultWeight().padding(horizontal = 7.dp)) {
                        Label(book.title)
                        Label(book.subtitle, 10, muted)
                    }
                    if (book == first) Label(countdown, 10, mint)
                }
            }
        }
        second -> Box(frame, contentAlignment = Alignment.BottomCenter) {
            Cover(entry, first, GlanceModifier.fillMaxSize(), backdrop = true)
            Label(countdown, 14, modifier = GlanceModifier.fillMaxWidth().background(Color(0xBE000000)).padding(12.dp), centered = true)
        }
        else -> Column(frame.padding(10.dp)) {
            Row(GlanceModifier.fillMaxWidth().defaultWeight()) {
                Column(GlanceModifier.defaultWeight()) {
                    Label(date.format(DateTimeFormatter.ofPattern("d MMM")), 12, mint)
                    Label(if (days == 0L) L("Jour J") else L("J−%lld", days), if (days < 100) 22 else 16)
                }
                Cover(entry, first, GlanceModifier.width(48.dp).fillMaxHeight())
            }
            Label(first.title, 15, lines = 2)
            Label(first.subtitle, 11, muted)
        }
    }
}

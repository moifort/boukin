// The app's first package, kept for these classes alone. Android knows a widget placed on a home
// screen by the full name of its receiver, and WorkManager a scheduled work by the full name of its
// worker: under another name, the update removes every placed widget and drops tonight's refresh.
package com.polyforms.shiori.widgets

import android.content.Context
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.polyforms.boukin.widgets.OverviewWidget
import com.polyforms.boukin.widgets.PileWidget
import com.polyforms.boukin.widgets.ReadingWidget
import com.polyforms.boukin.widgets.ReleaseWidget
import com.polyforms.boukin.widgets.ShelfKind
import com.polyforms.boukin.widgets.StatisticsWidget
import com.polyforms.boukin.widgets.reloadWidgets
import java.time.Duration
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

class ReadingWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = ReadingWidget()
}

class PileWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = PileWidget()
}

class StatisticsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = StatisticsWidget()
}

class OverviewWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = OverviewWidget()
}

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

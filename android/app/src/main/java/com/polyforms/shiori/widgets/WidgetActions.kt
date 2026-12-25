package com.polyforms.shiori.widgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.annotation.Keep
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import com.polyforms.shiori.MainActivity
import com.polyforms.shiori.features.home.Dashboard
import com.polyforms.shiori.features.listening.AudiblePlayers
import com.polyforms.shiori.features.listening.ListeningTitle
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.SnapshotCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class WidgetRoute(
    val destination: String,
    val item: String?,
    /** What the alert tapped said, which names the release it told: never in a widget's link. */
    val alert: String? = null,
) {
    companion object {
        private val destinations = setOf("book", "progress", "pile", "audio", "release", "statistics", "discovery", "home")

        fun parse(uri: Uri): WidgetRoute? {
            if (uri.scheme != "shiori" || uri.host != "widget") return null
            val destination = uri.pathSegments.singleOrNull()?.takeIf { it in destinations } ?: return null
            return WidgetRoute(destination, uri.getQueryParameter("id"))
        }
    }
}

internal fun GlanceModifier.open(destination: String, book: WidgetBook? = null): GlanceModifier {
    val uri = Uri.Builder().scheme("shiori").authority("widget").appendPath(destination)
    if (book != null) uri.appendQueryParameter("id", book.id)
    return clickable(actionStartActivity(Intent(Intent.ACTION_VIEW, uri.build(), AppContext.get(), MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)))
}

@Keep
class ShufflePile : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        if (WidgetFiles.shuffle()) reloadWidgets(ShelfKind.PILE, ShelfKind.OVERVIEW)
    }
}

private val recording = ActionParameters.Key<String>("asin")
private val skip = ActionParameters.Key<Int>("seconds")

internal fun playback(asin: String, seconds: Int = 0) =
    actionRunCallback<WidgetPlayback>(actionParametersOf(recording to asin, skip to seconds))

@Keep
class WidgetPlayback : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val asin = parameters[recording] ?: return
        val seconds = parameters[skip] ?: 0
        val snapshot = WidgetFiles.snapshot() ?: return
        val book = snapshot.visible.audio?.book?.takeIf { it.asin == asin } ?: return
        val cover = withContext(Dispatchers.IO) {
            SnapshotCache("dashboard", 5, Dashboard.serializer()).read()?.reading?.firstOrNull { it.audibleAsin == asin }?.coverURL
        }
        withContext(Dispatchers.Main.immediate) {
            if (snapshot.owner != WidgetFiles.reader) return@withContext
            val player = AudiblePlayers.app(context)
            val title = ListeningTitle(asin, book.title, book.subtitle, cover, book.id)
            when {
                seconds != 0 -> player.skipFromWidget(title, seconds.toDouble())
                player.title?.asin == asin -> player.togglePlayPause()
                else -> player.play(title)
            }
        }
    }
}

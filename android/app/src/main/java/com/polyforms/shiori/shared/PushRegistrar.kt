package com.polyforms.shiori.shared

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.polyforms.shiori.MainActivity
import com.polyforms.shiori.R
import com.polyforms.shiori.features.settings.NotificationsApi
import com.polyforms.shiori.widgets.WidgetRoute
import java.net.URI
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/** Whether the reader lets Shiori notify: still to ask, allowed, refused. */
enum class NotificationAuthorization { NOT_DETERMINED, AUTHORIZED, DENIED }

/**
 * The phone's side of the release alerts: the permission, the FCM token handed to the server,
 * forgotten at sign-out. The permission is asked through [requester], which the activity sets.
 */
object PushRegistrar {
    const val CHANNEL = "release-alerts"

    /** The first channel, made at the default importance: no banner while the app was open.
     *  Android restores a deleted channel's settings when the same id is made again, so the
     *  high-importance one takes a new id and this one is removed. */
    private const val FORMER_CHANNEL = "alerts"
    private var currentToken: String? = null

    /** The answer the permission prompt owes. */
    var pendingAnswer: kotlinx.coroutines.CompletableDeferred<Boolean>? = null

    /** Asks Android for the permission; set by the screen that can show the prompt. */
    var requester: (suspend () -> Boolean)? = null

    /** A tap on an alert that opens neither the home nor an invitation: the News tab opens, as on iOS. Replayed, since a tap on an alert
     *  shown while the app was closed arrives before the signed-in screen collects it. */
    val openNews = MutableSharedFlow<Unit>(replay = 1, extraBufferCapacity = 1)

    /** « Voir ma bibliothèque » at the end of a flow shown over a tab: the flow closes and the Library tab comes forward. */
    val openLibrary = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    /** Whether the activity was opened by a tap on an alert: ours, or one the system drew
     *  while the app was closed, which carries FCM's message id and the alert's data. */
    fun isTappedAlert(intent: Intent): Boolean =
        intent.getBooleanExtra(MainActivity.OPEN_NEWS, false) ||
            (intent.extras?.containsKey("google.message_id") == true && intent.action != Intent.ACTION_SEND)

    /** The server's kind of a release alert, which it sends as the notification's tag. */
    internal const val RELEASE_KIND = "translation"

    /** What a release alert said, handed to the activity with its tap: it names the release the home turns to. */
    const val ALERT = "alert"

    /**
     * Where a tapped alert opens the home: a release out on its hero page, a recommendation on the
     * home itself. Null for an alert whose link is not the home's. One the system drew while the app
     * was closed hands over its link alone, neither its kind nor its words: the home opens on its top.
     */
    internal fun homeRoute(link: String?, alert: String?): WidgetRoute? {
        val host = link?.let { runCatching { URI(it).host }.getOrNull() }
        if (host != "home") return null
        return if (alert != null) WidgetRoute("release", null, alert) else WidgetRoute("home", null)
    }

    private val context: Context get() = AppContext.get()
    private val isReady: Boolean get() = FirebaseApp.getApps(context).isNotEmpty()
    private val prefs get() = context.getSharedPreferences("push", Context.MODE_PRIVATE)
    private var asked: Boolean
        get() = prefs.getBoolean("asked", false)
        set(value) { prefs.edit().putBoolean("asked", value).apply() }

    fun authorization(): NotificationAuthorization {
        val enabled = NotificationManagerCompat.from(context).areNotificationsEnabled()
        val granted = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        return authorizationStatus(Build.VERSION.SDK_INT, enabled, granted, asked)
    }

    internal fun authorizationStatus(
        sdkInt: Int,
        enabled: Boolean,
        granted: Boolean,
        asked: Boolean,
    ): NotificationAuthorization {
        if (sdkInt < 33) return if (enabled) NotificationAuthorization.AUTHORIZED else NotificationAuthorization.DENIED
        return when {
            granted && enabled -> NotificationAuthorization.AUTHORIZED
            // On Android 13+, areNotificationsEnabled() is false until POST_NOTIFICATIONS is
            // granted: only a granted-then-disabled toggle or a prior refusal means DENIED.
            granted || asked -> NotificationAuthorization.DENIED
            else -> NotificationAuthorization.NOT_DETERMINED
        }
    }

    /** One kind replaces its last alert when tagged; untagged alerts keep their own id. */
    internal fun notificationId(tag: String?, messageId: String?): Int =
        if (tag != null) 0 else messageId.hashCode()

    suspend fun requestPermission(): Boolean {
        if (Showcase.isOn) return true
        val granted = when (authorization()) {
            NotificationAuthorization.AUTHORIZED -> true
            NotificationAuthorization.DENIED -> false
            NotificationAuthorization.NOT_DETERMINED -> {
                val prompt = requester ?: return false
                prompt().also { asked = true }
            }
        }
        if (granted) refreshRegistration()
        return granted
    }

    suspend fun refreshRegistration() {
        if (!isReady || authorization() != NotificationAuthorization.AUTHORIZED) return
        try {
            register(FirebaseMessaging.getInstance().token.await())
        } catch (error: Exception) {
            reportError(error)
        }
    }

    suspend fun register(token: String) {
        currentToken = token
        if (!isReady || FirebaseAuth.getInstance().currentUser == null) return
        try {
            NotificationsApi.registerDevice(token)
        } catch (error: Exception) {
            reportError(error)
        }
    }

    suspend fun forgetDevice() {
        val token = currentToken ?: return
        currentToken = null
        runCatching { NotificationsApi.unregisterDevice(token) }
    }

    /** High importance, so an alert shows as a banner even while the app is open, as iOS
     *  presents it. */
    fun createChannel(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.deleteNotificationChannel(FORMER_CHANNEL)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, L("Alertes"), NotificationManager.IMPORTANCE_HIGH))
    }
}

/** FCM's entry: a new token goes to the server, an alert arriving while the app is open is
 *  shown in the alerts channel (the system shows it itself when the app is closed), as iOS
 *  still shows a banner in the foreground. */
class ShioriMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        AppScope.launch { PushRegistrar.register(token) }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val notification = message.notification ?: return
        val id = PushRegistrar.notificationId(notification.tag, message.messageId)
        val requestCode = notification.tag?.hashCode() ?: id
        val open = PendingIntent.getActivity(
            this,
            requestCode,
            Intent(this, MainActivity::class.java)
                .putExtra(MainActivity.OPEN_NEWS, true)
                .putExtra("link", message.data["link"])
                .putExtra(PushRegistrar.ALERT, notification.body.takeIf { notification.tag == PushRegistrar.RELEASE_KIND })
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val shown = NotificationCompat.Builder(this, PushRegistrar.CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentTitle(notification.title)
            .setContentText(notification.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(notification.body))
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED || Build.VERSION.SDK_INT < 33) {
            // One kind replaces its last alert, as the server's tag asks; the iOS thread.
            NotificationManagerCompat.from(this).notify(notification.tag, id, shown)
        }
    }
}

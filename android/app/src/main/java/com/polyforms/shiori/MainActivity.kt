package com.polyforms.shiori

import android.content.Intent
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.polyforms.shiori.features.friends.InvitationLink
import com.polyforms.shiori.widgets.WidgetRoute
import com.polyforms.shiori.shared.PushRegistrar
import kotlinx.coroutines.flow.MutableSharedFlow
import com.polyforms.shiori.shared.DisplayChoices
import com.polyforms.shiori.shared.Showcase
import com.polyforms.shiori.shared.components.AppAppearance
import com.polyforms.shiori.shared.components.LocalAppAppearance
import com.polyforms.shiori.shared.components.LocalCoverGridSize
import com.polyforms.shiori.shared.components.isAppInDarkTheme
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import com.polyforms.shiori.shared.platform.tagsAreIdentifiers
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The system splash is the bare black the curtain opens on: removed at once, no fade,
        // so the opening is one piece and its icon appears once.
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
            splashScreen.setOnExitAnimationListener { it.remove() }
        }
        drawBars(isDark = DisplayChoices.appearance.isDark ?: isPhoneDark(resources))
        // The captures draw the App Store fixtures alone, without a session.
        if (BuildConfig.DEBUG && intent.getBooleanExtra("showcase", false)) Showcase.isOn = true
        val preview = if (BuildConfig.DEBUG) intent.getStringExtra("preview") else null
        // `--es appearance light|dark`: a capture in either mode, whatever the phone is set to.
        val appearance = if (BuildConfig.DEBUG) intent.getStringExtra("appearance") else null
        // Android hands the same intent back to an activity it builds again, on a rotation, a switch
        // to dark mode or a return after the process was ended: only the first one is an arrival.
        if (savedInstanceState == null) route(intent)
        setContent {
            CompositionLocalProvider(
                LocalCoverGridSize provides DisplayChoices.gridSize,
                LocalAppAppearance provides (appearance?.let { AppAppearance.kept(it) } ?: DisplayChoices.appearance),
            ) {
                val isDark = isAppInDarkTheme()
                LaunchedEffect(isDark) { drawBars(isDark) }
                ShioriTheme(dark = isDark) {
                    if (preview != null) DebugPreviews(preview) else Box(Modifier.tagsAreIdentifiers(), propagateMinConstraints = true) { ConnectedRoot() }
                }
            }
        }
    }

    /** The system bars' icons read on the app's appearance, which may not be the phone's. */
    private fun drawBars(isDark: Boolean) = enableEdgeToEdge(
        SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { isDark },
        // The scrims `enableEdgeToEdge` draws under three buttons by default.
        SystemBarStyle.auto(Color.argb(0xe6, 0xFF, 0xFF, 0xFF), Color.argb(0x80, 0x1b, 0x1b, 0x1b)) { isDark },
    )

    private fun isPhoneDark(resources: Resources): Boolean =
        resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        route(intent)
    }

    /** A tapped alert opens the page it links to, the home on what it told or the News tab, as on
     *  iOS; an invitation link asks before it is taken up. An alert reaches here two ways: shown by [ShioriMessagingService] while the app
     *  is open, with [OPEN_NEWS], or shown by the system while it is closed, which hands the
     *  activity FCM's own extras. */
    private fun route(intent: Intent) {
        intent.data?.let { WidgetRoute.parse(it) }?.let {
            widgetRoutes.tryEmit(it)
            intent.data = null
            return
        }
        if (PushRegistrar.isTappedAlert(intent)) {
            val link = intent.getStringExtra(PushRegistrar.LINK)
            val code = link?.let { InvitationLink.code(android.net.Uri.parse(it)) }
            val home = PushRegistrar.homeRoute(link, intent.getStringExtra(PushRegistrar.KIND), intent.getStringExtra(PushRegistrar.BODY))
            if (code != null || home != null) {
                if (code != null) invitations.tryEmit(code) else if (home != null) widgetRoutes.tryEmit(home)
                intent.removeExtra(PushRegistrar.LINK)
                intent.removeExtra(PushRegistrar.KIND)
                intent.removeExtra(PushRegistrar.BODY)
                intent.removeExtra(OPEN_NEWS)
                intent.removeExtra("google.message_id")
                return
            }
            PushRegistrar.openNews.tryEmit(Unit)
        }
        intent.data?.let(InvitationLink::code)?.let { invitations.tryEmit(it) }
        if (intent.type in CSV_TYPES) {
            val file = if (intent.action == Intent.ACTION_VIEW) {
                intent.data
            } else if (android.os.Build.VERSION.SDK_INT >= 33) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, android.net.Uri::class.java)
            } else {
                @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            file?.let { goodreadsFiles.tryEmit(it) }
            return
        }
        if (intent.action == Intent.ACTION_SEND) {
            val image = if (android.os.Build.VERSION.SDK_INT >= 33) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, android.net.Uri::class.java)
            } else {
                @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            val link = intent.getStringExtra(Intent.EXTRA_TEXT)?.let { Regex("https?://\\S+").find(it)?.value }
            when {
                image != null -> shared.tryEmit(SharedIntake.Image(image))
                link != null -> shared.tryEmit(SharedIntake.Link(link))
            }
        }
    }

    companion object {
        const val OPEN_NEWS = "openNews"
        val widgetRoutes = MutableSharedFlow<WidgetRoute>(replay = 1, extraBufferCapacity = 1)

        private val CSV_TYPES = setOf("text/csv", "text/comma-separated-values")

        /** A Goodreads export opened in Shiori, kept until the signed-in app imports it. */
        val goodreadsFiles = MutableSharedFlow<android.net.Uri>(replay = 1, extraBufferCapacity = 1)

        /** Invitation codes from tapped links, kept until the signed-in app takes them. */
        val invitations = MutableSharedFlow<String>(replay = 1, extraBufferCapacity = 1)

        /** What another app shared to Shiori, kept until the signed-in app scans it. */
        val shared = MutableSharedFlow<SharedIntake>(replay = 1, extraBufferCapacity = 1)
    }
}

/** The app, with what its pure components ask of the server handed to them. */
@Composable
private fun ConnectedRoot() = CompositionLocalProvider(
    com.polyforms.shiori.features.discover.LocalEditionPicker provides { book, dismiss, choose ->
        com.polyforms.shiori.features.discover.ReleaseCoverPicker(book, null, dismiss, onChosen = choose)
    },
    com.polyforms.shiori.shared.components.molecules.LocalCommunityRating provides
        com.polyforms.shiori.features.book.CommunityRatingSources.named,
    com.polyforms.shiori.features.book.components.pages.LocalReporter provides { report ->
        try {
            report.send()
            null
        } catch (failure: Exception) {
            if (com.polyforms.shiori.shared.isCancellation(failure)) throw failure
            com.polyforms.shiori.shared.reportError(failure)
        }
    },
) { ShioriRoot() }

/** A page or a photo shared from another app, opened on the scan. */
sealed interface SharedIntake {
    data class Link(val url: String) : SharedIntake
    data class Image(val uri: android.net.Uri) : SharedIntake
}

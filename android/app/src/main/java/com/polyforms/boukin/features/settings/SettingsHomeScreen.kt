package com.polyforms.boukin.features.settings

import com.polyforms.boukin.shared.SnapshotCache
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.coroutines.Dispatchers
import com.polyforms.boukin.shared.isCancellation
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.polyforms.boukin.BuildConfig
import com.polyforms.boukin.features.auth.AuthSession
import com.polyforms.boukin.features.auth.LocalAuthSession
import com.polyforms.boukin.features.import.AmazonImportSheet
import com.polyforms.boukin.features.import.ImportSource
import com.polyforms.boukin.shared.platform.BoukinSheet
import com.polyforms.boukin.features.onboarding.LocalAccount
import com.polyforms.boukin.features.onboarding.OnboardingApi
import com.polyforms.boukin.features.settings.components.pages.ChangelogPage
import com.polyforms.boukin.features.settings.components.pages.FeedbackSheet
import com.polyforms.boukin.features.settings.components.pages.NotificationSettingsAction
import com.polyforms.boukin.features.settings.components.pages.NotificationSettingsPage
import com.polyforms.boukin.features.settings.components.pages.ProfileSettingsAction
import com.polyforms.boukin.features.settings.components.pages.ProfileSettingsPage
import com.polyforms.boukin.features.settings.components.pages.SettingsDestination
import com.polyforms.boukin.features.settings.components.pages.SettingsHomeAction
import com.polyforms.boukin.features.settings.components.pages.SettingsHomePage
import com.polyforms.boukin.features.subscription.LocalSubscriptionStore
import com.polyforms.boukin.features.subscription.components.pages.PremiumSheet
import com.polyforms.boukin.features.subscription.components.pages.PremiumTrigger
import com.polyforms.boukin.shared.DisplayChoices
import com.polyforms.boukin.shared.L

import com.polyforms.boukin.shared.PushRegistrar
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.platform.shareFile
import com.polyforms.boukin.shared.platform.currentNavigator
import com.polyforms.boukin.shared.reportError
import com.polyforms.boukin.shared.sendFeedback
import kotlinx.coroutines.launch
import java.io.File

/** The settings, connected: each page they open, the export of the library, a word to us. */
@Composable
fun SettingsHomeScreen(onClose: (() -> Unit)? = null) {
    val navigator = currentNavigator
    val store = LocalSubscriptionStore.current
    val session = LocalAuthSession.current
    val account = LocalAccount.current
    var source by remember { mutableStateOf<ImportSource?>(null) }
    var goodreads by remember { mutableStateOf(false) }
    var feedback by remember { mutableStateOf(false) }
    var notifications by remember { mutableStateOf(PushRegistrar.authorization()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { notifications = PushRegistrar.authorization() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val export = remember { LibraryExportViewModel(File(context.cacheDir, LibraryExportViewModel.FOLDER)) }
    val audibleOnly = remember { AudibleOnlyViewModel() }
    LaunchedEffect(Unit) { audibleOnly.load() }
    // An import closes back onto the settings: the first book makes the export possible.
    val importShown = source != null || goodreads
    LaunchedEffect(importShown) { if (!importShown) export.load() }
    LaunchedEffect(export.file) {
        val file = export.file ?: return@LaunchedEffect
        export.file = null
        context.shareFile(file, "text/csv")
    }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        SettingsHomePage(
            account.firstName,
            account.avatar,
            session.user?.displayName ?: session.user?.email,
            store.isPremium,
            notifications,
            audibleOnly.isOn,
            export.state,
            BuildConfig.VERSION_NAME,
            BuildConfig.VERSION_CODE.toString(),
            audibleOnlyRefusals = audibleOnly.refusals,
            appearance = DisplayChoices.appearance,
        ) { action ->
            when (action) {
                is SettingsHomeAction.Open -> navigator.push {
                    when (action.destination) {
                        SettingsDestination.PROFILE -> ProfileSettingsScreen()
                        SettingsDestination.NOTIFICATIONS -> NotificationSettingsScreen()
                        SettingsDestination.GRID_SIZE -> CoverGridSizeScreen()
                        SettingsDestination.CHANGELOG -> ChangelogScreen()
                    }
                }
                is SettingsHomeAction.SetAudibleOnly -> scope.launch { audibleOnly.set(action.enabled) }
                // Kept on the phone, drawn by the app's root.
                is SettingsHomeAction.SetAppearance -> DisplayChoices.keep(action.appearance)
                SettingsHomeAction.ShowFeedback -> feedback = true
                is SettingsHomeAction.OpenSource -> source = action.source
                SettingsHomeAction.OpenGoodreads -> goodreads = true
                SettingsHomeAction.ExportLibrary -> scope.launch { export.export() }
            }
        }
        ScreenBar(title = L("Réglages"), onClose = onClose)
    }
    source?.let { AmazonImportSheet(it) { source = null } }
    if (goodreads) BoukinSheet({ goodreads = false }) { dismiss ->
        com.polyforms.boukin.features.goodreads.GoodreadsSourceScreen(dismiss)
    }
    if (feedback) FeedbackSheet({ feedback = false }, ::sendFeedback)
}

/** The account page, connected: the subscription from the store and its sheet. */
@Composable
fun ProfileSettingsScreen(onClose: (() -> Unit)? = null) {
    val scope = rememberCoroutineScope()
    val session = LocalAuthSession.current
    val account = LocalAccount.current
    val store = LocalSubscriptionStore.current
    var premium by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf<AccountAvatar?>(null) }
    var deleting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        ProfileSettingsPage(
            account.firstName,
            saving ?: account.avatar,
            saving != null,
            store.isPremium,
            session.user?.displayName,
            (session.user?.uid ?: "").take(8),
            deleting,
            error,
        ) { action ->
            scope.launch {
                when (action) {
                    is ProfileSettingsAction.ChangeAvatar -> {
                        saving = action.avatar
                        error = null
                        try {
                            account.showAvatar(OnboardingApi.changeAvatar(action.avatar))
                        } catch (failure: Exception) {
                            error = reportError(failure)
                        } finally {
                            saving = null
                        }
                    }
                    ProfileSettingsAction.ShowPremium -> premium = true
                    ProfileSettingsAction.SignOut -> {
                        error = null
                        PushRegistrar.forgetDevice()
                        session.signOut()
                    }
                    ProfileSettingsAction.DeleteAccount -> {
                        deleting = true
                        error = null
                        try {
                            SettingsApi.deleteAccount()
                        } catch (failure: Exception) {
                            if (AuthSession.dropSessionIfAccountIsGone()) return@launch
                            error = reportError(failure)
                            deleting = false
                            return@launch
                        }
                        session.signOut()
                    }
                }
            }
        }
        ScreenBar(title = L("Profil"), onClose = onClose)
    }
    if (premium) PremiumSheet(PremiumTrigger.DISCOVER) { premium = false }
}

/** The alerts page, connected: the server's switches and the phone's permission. */
@Composable
fun NotificationSettingsScreen() {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var settings by remember { mutableStateOf<NotificationSettings?>(null) }
    var authorization by remember { mutableStateOf(PushRegistrar.authorization()) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        try {
            settings = NotificationsApi.settings()
        } catch (failure: Exception) {
            error = reportError(failure)
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { authorization = PushRegistrar.authorization() }
    suspend fun set(kinds: List<AlertKind>, enabled: Boolean) {
        val before = settings ?: return
        val changed = kinds.filter { (it in before.enabled) != enabled }
        if (changed.isEmpty()) return
        settings = before.copy(enabled = if (enabled) before.enabled + changed else before.enabled - changed.toSet())
        saving = true
        try {
            if (enabled) {
                PushRegistrar.requestPermission()
                authorization = PushRegistrar.authorization()
            }
            for (kind in changed) settings = NotificationsApi.setAlert(kind, enabled)
        } catch (failure: Exception) {
            settings = before
            error = reportError(failure)
        } finally {
            saving = false
        }
    }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        NotificationSettingsPage(settings, authorization, error, saving) { action ->
            when (action) {
                is NotificationSettingsAction.Set -> scope.launch { set(listOf(action.kind), action.enabled) }
                is NotificationSettingsAction.SilenceAll -> scope.launch { set(AlertKind.entries, !action.silenced) }
                NotificationSettingsAction.Allow -> scope.launch {
                    PushRegistrar.requestPermission()
                    authorization = PushRegistrar.authorization()
                }
                NotificationSettingsAction.OpenSystemSettings -> context.startActivity(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }
        }
        ScreenBar(title = L("Notifications"))
    }
}

/** The release notes, connected: opened on the notes shown last, one snapshot per language, refreshed silently. */
@Composable
fun ChangelogScreen() {
    val cache = remember { SnapshotCache("changelog-${java.util.Locale.getDefault().language}", 1, ListSerializer(ChangelogEntry.serializer())) }
    var entries by remember { mutableStateOf(cache.read() ?: emptyList()) }
    var loading by remember { mutableStateOf(entries.isEmpty()) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    suspend fun load() {
        loading = entries.isEmpty()
        error = null
        try {
            val fetched = SettingsApi.changelog()
            entries = fetched
            scope.launch(Dispatchers.IO) { cache.write(fetched) }
        } catch (failure: Exception) {
            // Over notes on screen a failure says nothing; it is still reported.
            val message = reportError(failure)
            if (!isCancellation(failure) && entries.isEmpty()) error = message
        } finally {
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
        ChangelogPage(entries, loading, error) { load() }
        ScreenBar(title = L("Nouveautés"))
    }
}

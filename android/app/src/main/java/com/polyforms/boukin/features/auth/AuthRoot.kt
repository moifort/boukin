package com.polyforms.boukin.features.auth

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.rememberCoroutineScope
import com.polyforms.boukin.features.people.KnownPeople
import com.polyforms.boukin.features.people.LocalKnownPeople
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.polyforms.boukin.ContentView
import com.polyforms.boukin.features.onboarding.AccountEnvironment
import com.polyforms.boukin.features.onboarding.LocalAccount
import com.polyforms.boukin.features.onboarding.OnboardingGate
import com.polyforms.boukin.features.onboarding.OnboardingLibrariesPending
import com.polyforms.boukin.features.onboarding.OnboardingOrder
import com.polyforms.boukin.features.onboarding.OnboardingScreen
import com.polyforms.boukin.features.subscription.LocalSubscriptionStore
import com.polyforms.boukin.features.subscription.SubscriptionStore
import com.polyforms.boukin.shared.AuthEvents
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.Showcase
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.styles.BoukinTheme
import com.polyforms.boukin.shared.services.AppSupportGate
import com.polyforms.boukin.shared.shell.CoverVeil
import com.polyforms.boukin.shared.shell.CoverWall
import com.polyforms.boukin.shared.shell.LaunchCurtainHost
import com.polyforms.boukin.shared.components.molecules.ConfirmationHost
import com.polyforms.boukin.shared.shell.OpeningProgress
import com.polyforms.boukin.shared.shell.UpdateRequiredView

/**
 * The root: the update gate, the sign-in over the cover wall, the onboarding, then the app,
 * under the launch curtain until the launch request answered.
 */
@Composable
fun AuthRoot() {
    val context = LocalContext.current
    val session = remember { AuthSession() }
    val gate = remember { OnboardingGate() }
    val support = remember { AppSupportGate() }
    val subscriptions = remember { SubscriptionStore(context) }
    val showcase = Showcase.isOn
    val people = rememberCoroutineScope().let { scope -> remember { KnownPeople(scope) } }

    LaunchedEffect(Unit) {
        AuthEvents.onAccountMayBeGone = { AuthSession.dropSessionIfAccountIsGone() }
        if (!showcase) support.check()
    }
    val scope = rememberCoroutineScope()
    // Back to the front: the floor may have been raised meanwhile.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { if (!showcase) scope.launch { support.check() } }
    // The library steps still ahead of the account, read when it signs in.
    var librariesPending by remember { mutableStateOf(false) }
    // The launch curtain is gone: a word meant to be seen waits for it.
    var curtainLifted by remember { mutableStateOf(false) }
    // The account the launch is remembered for: the signed-in reader, or the showcase's.
    val accountID = if (showcase) "showcase" else session.user?.uid
    // Whom a book's sheets offer to name: what this phone kept for the account, before anything draws them.
    LaunchedEffect(accountID) { people.open(accountID) }
    LaunchedEffect(session.user?.uid) {
        librariesPending = !showcase && OnboardingLibrariesPending.isPending(session.user?.uid)
        if (session.user != null || showcase) gate.refresh(accountID, subscriptions) else gate.reset()
    }

    val update = support.state as? AppSupportGate.State.UpdateRequired
    // Where an account whose onboarding the server holds opens: the wall, the library steps it has
    // not seen yet, or the app.
    val readyRoute = OnboardingOrder.ready(requiresSubscription = !showcase && subscriptions.isPremium == false, librariesPending = librariesPending)
    val showsWall = update == null && !showcase && (
        session.user == null || gate.state == OnboardingGate.State.Loading || gate.state == OnboardingGate.State.Required ||
            (gate.state == OnboardingGate.State.Ready && readyRoute == OnboardingOrder.Ready.LIBRARIES)
        )

    CompositionLocalProvider(
        LocalAuthSession provides session,
        LocalSubscriptionStore provides subscriptions,
        LocalKnownPeople provides people,
        LocalAccount provides AccountEnvironment(gate.firstName, gate.avatar, gate::showAvatar),
    ) {
        LaunchCurtainHost(ready = session.user == null || gate.state != OnboardingGate.State.Loading, onLifted = { curtainLifted = true }) {
            Box(Modifier.fillMaxSize()) {
                if (showsWall) CoverWall()
                when {
                    update != null -> UpdateRequiredView(update.storeURL)
                    session.user == null && !showcase -> BoukinTheme(dark = true) { LoginScreen() }
                    else -> when (val route = gate.state) {
                        OnboardingGate.State.Loading -> BoukinTheme(dark = true) {
                            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                CoverVeil(covering = true)
                                OpeningProgress(L("Préparation de votre bibliothèque…"))
                            }
                        }
                        OnboardingGate.State.Required -> BoukinTheme(dark = true) {
                            val context = androidx.compose.ui.platform.LocalContext.current
                            OnboardingScreen(onCompleted = { name, avatar ->
                                librariesPending = false
                                gate.markCompleted(name, avatar)
                                // A new reader who did not arrive on a link may have one waiting: from
                                // Google Play's install referrer, or copied by the invitation page.
                                if (com.polyforms.boukin.MainActivity.invitations.replayCache.isEmpty()) {
                                    com.polyforms.boukin.features.friends.PastedInvitation.markPending(context)
                                }
                            })
                        }
                        // No free plan: the wall stands in for the app until the account subscribes,
                        // the library's preparation going on behind it.
                        OnboardingGate.State.Ready -> if (readyRoute == OnboardingOrder.Ready.WALL) {
                            com.polyforms.boukin.features.subscription.SubscriptionWallScreen()
                        } else if (readyRoute == OnboardingOrder.Ready.LIBRARIES) {
                            // Left the wizard on the free month and subscribed since: the library steps
                            // they have not seen, then the app.
                            BoukinTheme(dark = true) {
                                OnboardingScreen(onCompleted = { _, _ -> librariesPending = false }, startsAtLibraries = true)
                            }
                        } else Box(Modifier.fillMaxSize()) {
                            androidx.compose.runtime.key(accountID) { ContentView(widgetOwner = accountID.takeUnless { showcase }) }
                            // Opened on its memory, the network out of reach: said once, in the
                            // middle, gone by itself.
                            ConfirmationHost(if (curtainLifted) gate.offlineNotice else null) { gate.offlineNotice = null }
                            if (com.polyforms.boukin.features.home.LibraryPreparation.isActive) {
                                BoukinTheme(dark = true) {
                                    Box(Modifier.fillMaxSize()) {
                                        CoverVeil(covering = true)
                                        com.polyforms.boukin.features.home.LibraryPreparationView()
                                    }
                                }
                            }
                        }
                        is OnboardingGate.State.Failed -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            FailureState(L("Connexion impossible"), route.message) { gate.refresh(accountID, subscriptions) }
                        }
                    }
                }
            }
        }
    }
}

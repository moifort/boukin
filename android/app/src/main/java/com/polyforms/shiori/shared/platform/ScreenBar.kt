package com.polyforms.shiori.shared.platform

import androidx.compose.foundation.layout.Column
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.runtime.Stable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.text.font.FontWeight
import com.polyforms.shiori.features.onboarding.LocalAccount
import com.polyforms.shiori.features.settings.SettingsHomeScreen
import com.polyforms.shiori.shared.components.molecules.AccountAvatarButton
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton
import com.polyforms.shiori.shared.components.styles.Shiori

/**
 * A pushed screen's bar, floating over its content as iOS 26 draws it: the back button, an
 * inline title, the trailing buttons, each in its own glass.
 */
@Composable
fun BoxScope.ScreenBar(
    title: String? = null,
    onBack: (() -> Unit)? = LocalNavigator.current?.let { nav -> { nav.pop() } },
    /** A sheet's root: Fermer, an xmark, in place of Back. */
    onClose: (() -> Unit)? = null,
    /** A line under the title, as a navigation subtitle; alone where the page names itself. */
    subtitle: String? = null,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    // A page taken up again over the app has nothing behind it to go back to.
    val close = onClose ?: onBack.takeIf { LocalTakenUpPage.current != null }
    Box(Modifier.align(Alignment.TopCenter).fillMaxWidth().statusBarsPadding().height(56.dp).padding(horizontal = 16.dp)) {
        if (close != null) {
            Box(Modifier.align(Alignment.CenterStart)) { ToolbarIconButton(L("Fermer"), "xmark", onClick = close) }
        } else if (onBack != null) {
            Box(Modifier.align(Alignment.CenterStart)) { ToolbarIconButton(L("Retour"), "chevron.left", onClick = onBack) }
        }
        val shown = title ?: LocalScreenTitle.current?.text
        Column(Modifier.align(Alignment.Center).padding(horizontal = 112.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (shown != null) {
                Text(shown, style = Shiori.type.headline, color = Shiori.colors.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (subtitle != null) {
                Text(subtitle, style = Shiori.type.footnote, color = Shiori.colors.secondaryLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Row(Modifier.align(Alignment.CenterEnd), horizontalArrangement = Arrangement.spacedBy(8.dp), content = trailing)
    }
}

/** The id of the book page taken up again over the app, on that page alone: the list under it may show the same book. */
val LocalTakenUpPage = staticCompositionLocalOf<String?> { null }

/** A screen still loading: a spinner in the middle. */
@Composable
fun LoadingScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
}

/**
 * The title a pushed screen's page names, for its [ScreenBar] to draw inline beside Back. Each
 * screen of a [NavigationStack] holds one; a page sets it through [LargeTitle].
 */
@Stable
class ScreenTitle {
    var text by mutableStateOf<String?>(null)
}

val LocalScreenTitle = staticCompositionLocalOf<ScreenTitle?> { null }

/**
 * A page's title. On a pushed screen iOS draws it inline in the bar, beside Back (the stack's
 * root is inline, and pushed pages inherit it): there the page keeps only the bar's room and
 * hands the title to the [ScreenBar]. Elsewhere, a large title scrolling away with the content.
 */
@Composable
fun LargeTitle(title: String, modifier: Modifier = Modifier) {
    val screen = LocalScreenTitle.current
    if (screen != null) {
        // Set once and kept: the title sits in a lazy list, and scrolling it out of the list
        // must not take the bar's title with it.
        SideEffect { screen.text = title }
        Spacer(modifier.statusBarsPadding().height(56.dp))
        return
    }
    Text(
        title,
        style = Shiori.type.largeTitle,
        color = Shiori.colors.label,
        modifier = modifier.statusBarsPadding().padding(top = 56.dp).padding(horizontal = 20.dp, vertical = 4.dp),
    )
}

/**
 * Whether a bar that scrolls away is called: sent away while the reader scrolls down, called
 * back by scrolling up, as Safari brings its bar back, and always shown at the very top. Hand
 * [connection] to the page's scroll container (`Modifier.nestedScroll`), or to any of its
 * ancestors, which hear every scroll beneath them.
 */
@Stable
class ScrollAwayState {
    var isCalled by mutableStateOf(true)
        private set

    /** The page has scrolled off its top, so the bar, when called, sits on it. */
    var isOffTop by mutableStateOf(false)
        private set

    /** The bar shows over the page rather than over its top: it needs a ground. */
    val coversPage: Boolean get() = isCalled && isOffTop

    /**
     * Whether the bar draws its ground. In light, a page off its top always does, bar called or sent
     * away: text running under the time is two lines over each other on a pale ground. In dark the
     * covers run up under the clock, and only a called bar takes one.
     */
    fun showsGround(isDark: Boolean): Boolean = if (isDark) coversPage else isOffTop

    fun call(called: Boolean) {
        isCalled = called
    }

    fun leaveTop(offTop: Boolean) {
        isOffTop = offTop
    }

    val connection = object : NestedScrollConnection {
        override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
            when {
                // Pulled down past the top: the page is at its start.
                available.y > 0f -> {
                    leaveTop(false)
                    call(true)
                }
                consumed.y < -4f -> {
                    leaveTop(true)
                    call(false)
                }
                consumed.y > 4f -> call(true)
            }
            return Offset.Zero
        }
    }
}

@Composable
fun rememberScrollAwayState() = remember { ScrollAwayState() }

/**
 * The bar the home draws, on a page that scrolls: the page's name on the left, the page's buttons
 * on the right, each on its own glass, all sent away together while the reader scrolls down and
 * called back by scrolling up. The bar stays clear over the top of the page; called back further
 * down, its name would sit on a rail's title, so the page then fades under it, never darkened. The
 * reader's avatar comes last on the right, as on every tab's root.
 */
@Composable
fun BoxScope.ScrollAwayBar(
    title: String,
    state: ScrollAwayState,
    showsAccount: Boolean = true,
    /** Back, on a pushed page: it stays while the title and the buttons go, as the system's. */
    onBack: (() -> Unit)? = null,
    /** On a page closed by a button rather than by Back: that button, before the name, which stays too. */
    onClose: (() -> Unit)? = null,
    /** Buttons that stay, as a toolbar item outside the bar that scrolls away. */
    pinned: @Composable RowScope.() -> Unit = {},
    /** A line under the title, as a navigation subtitle: the list a page titled « Livres » belongs to. */
    subtitle: String? = null,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    val alpha by animateFloatAsState(if (state.isCalled) 1f else 0f, tween(250), label = "scrollAway")
    val ground = animateFloatAsState(if (state.showsGround(Shiori.colors.isDark)) 1f else 0f, tween(250), label = "scrollAwayGround")
    val showsGround by remember(ground) { derivedStateOf { ground.value > 0f } }
    val page = Shiori.colors.background
    Box(
        Modifier
            .align(Alignment.TopCenter)
            .fillMaxWidth()
            .statusBarsPadding()
            .height(72.dp)
            .graphicsLayer { this.alpha = ground.value }
            .background(Brush.verticalGradient(0f to page, 0.7f to page.copy(alpha = 0.85f), 1f to Color.Transparent)),
    )
    if (showsGround) {
        // The status bar's strip too, so the page does not show above the ground.
        Box(
            Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .windowInsetsTopHeight(WindowInsets.statusBars)
                .graphicsLayer { this.alpha = ground.value }
                .background(page),
        )
    }
    Row(
        Modifier
            .align(Alignment.TopCenter)
            .fillMaxWidth()
            .statusBarsPadding()
            .height(56.dp)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            ToolbarIconButton(L("Retour"), "chevron.left", onClick = onBack)
            Spacer(Modifier.width(12.dp))
        } else if (onClose != null) {
            ToolbarIconButton(L("Fermer"), "xmark", onClick = onClose)
            Spacer(Modifier.width(12.dp))
        }
        Column(Modifier.weight(1f).graphicsLayer { this.alpha = alpha }) {
            Text(
                title,
                style = Shiori.type.title2.copy(fontWeight = FontWeight.Bold),
                color = Shiori.colors.label,
                maxLines = 1,
            )
            if (subtitle != null) Text(subtitle, style = Shiori.type.footnote, color = Shiori.colors.secondaryLabel, maxLines = 1)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            if (state.isCalled) {
                Row(
                    Modifier.graphicsLayer { this.alpha = alpha },
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    trailing()
                    if (showsAccount) AccountSettingsButton()
                }
            }
            pinned()
        }
    }
}

/**
 * A pushed page's bar as iOS's `scrollAwayBar` draws it: Back stays, the title its page names
 * through [LargeTitle] sits on the left beside it and goes while the page scrolls down, with the
 * buttons that are not [pinned].
 */
@Composable
fun BoxScope.PushedScrollAwayBar(
    state: ScrollAwayState,
    /** The list the page belongs to, under its title. */
    subtitle: String? = null,
    pinned: @Composable RowScope.() -> Unit = {},
) {
    val navigator = LocalNavigator.current
    ScrollAwayBar(
        LocalScreenTitle.current?.text.orEmpty(),
        state,
        showsAccount = false,
        onBack = navigator?.let { nav -> { nav.pop() } },
        pinned = pinned,
        subtitle = subtitle,
    )
}

/**
 * The reader's avatar, opening the settings: the last button on the right of every tab's root bar,
 * so the account is one tap away wherever the reader is. Pushed pages keep their own bar.
 */
@Composable
fun AccountSettingsButton() {
    val account = LocalAccount.current
    var showsSettings by remember { mutableStateOf(false) }
    AccountAvatarButton(account.avatar, account.firstName) { showsSettings = true }
    if (showsSettings) {
        // In the phone's appearance, whatever the bar it was opened from is drawn in.
        com.polyforms.shiori.shared.components.styles.ShioriTheme {
            ShioriSheet({ showsSettings = false }) { dismiss ->
                Box(Modifier.fillMaxSize()) { NavigationStack { SettingsHomeScreen(onClose = dismiss) } }
            }
        }
    }
}

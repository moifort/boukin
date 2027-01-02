package com.polyforms.boukin.shared

import android.content.Context
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.BuildConfig
import com.polyforms.boukin.shared.components.styles.reduceMotion

/**
 * What a first-time bubble shows the reader, on the button it points at. Shown to everybody, the
 * reader who uses the feature already included, at each opening of the page until "Compris" is
 * pressed.
 */
enum class DiscoveryTip(val key: String) {
    /** The heart of an author's page. */
    AUTHOR("author"),

    /** The heart of a narrator's page. */
    NARRATOR("narrator"),

    /** The bell of a saga followed. */
    SERIES("series"),

    /** "Écouter", on a title from Audible. */
    LISTEN("listen"),

    /** The menu under a cover of "Livres". */
    LONG_PRESS("longPress"),

    /** The line of figures at the head of the home screen. */
    STATISTICS("statistics"),

    /** The recording not out yet of a book the reader does not hold: "+ Ajouter". */
    AWAIT_AUDIO_TO_ADD("awaitAudioToAdd"),

    /** The recording not out yet of a book they hold: the page's menu. */
    AWAIT_AUDIO("awaitAudio"),

    /** The edition in the app's language not out yet of a book they hold. */
    AWAIT_TRANSLATION("awaitTranslation"),

    /** "+ Ajouter" of a scanned book: its menu keeps it from friends. */
    HIDE_SCANNED("hideScanned"),

    /** The lock of a book about to be imported. */
    HIDE_IMPORTED("hideImported");

    /**
     * What "Compris" is remembered under: the two audio bubbles say one thing from two buttons,
     * and one "Compris" settles both.
     */
    val memory: String get() = if (this == AWAIT_AUDIO_TO_ADD) AWAIT_AUDIO.key else key

    val symbol: String
        get() = when (this) {
            AUTHOR, NARRATOR -> "heart"
            SERIES -> "bell"
            LISTEN -> "headphones"
            LONG_PRESS -> "hand.tap"
            STATISTICS -> "chart.bar"
            AWAIT_AUDIO_TO_ADD, AWAIT_AUDIO, AWAIT_TRANSLATION -> "binoculars"
            HIDE_SCANNED, HIDE_IMPORTED -> "lock"
        }

    val title: String
        get() = when (this) {
            AUTHOR -> L("Suivre cet auteur")
            NARRATOR -> L("Suivre cette voix")
            SERIES -> L("Série suivie")
            LISTEN -> L("À écouter ici")
            LONG_PRESS -> L("Un appui long")
            STATISTICS -> L("Toutes les statistiques")
            AWAIT_AUDIO_TO_ADD, AWAIT_AUDIO -> L("Pas encore en audio ?")
            // The app's own language: the English catalogue says English.
            AWAIT_TRANSLATION -> L("Pas encore en français ?")
            HIDE_SCANNED, HIDE_IMPORTED -> L("Ne pas partager")
        }

    val message: String
        get() = when (this) {
            AUTHOR -> L("Un cœur, et ses prochains livres apparaissent dans Découvrir.")
            NARRATOR -> L("Un cœur, et ses prochains enregistrements apparaissent dans Découvrir.")
            SERIES -> L("Une alerte annonce la sortie du prochain tome. La cloche l'arrête.")
            LISTEN -> L("Ce livre s'écoute directement dans Boukin, et reprend là où il s'était arrêté sur Audible.")
            LONG_PRESS -> L("Sur une couverture, il permet de noter, d'aimer ou d'ouvrir la série.")
            STATISTICS -> L("Toucher ces chiffres ouvre les années de lecture et les genres.")
            AWAIT_AUDIO_TO_ADD -> L("Ajouté aux envies en livre audio, il prévient le jour de sa sortie.")
            AWAIT_AUDIO -> L("Le menu guette l'édition audio et prévient le jour de sa sortie.")
            AWAIT_TRANSLATION -> L("Le menu guette la traduction et prévient le jour de sa sortie.")
            HIDE_SCANNED -> L("Coché en tête du menu, il cache aux amis le livre ajouté.")
            HIDE_IMPORTED -> L("Un cadenas fermé cache le livre aux amis. Le menu les ferme tous.")
        }

    /**
     * Whether what it shows ends in a notification: "Activer les alertes" then stands beside
     * "Compris", while Android was never asked.
     */
    val endsInAnAlert: Boolean get() = this == SERIES || this == AWAIT_AUDIO_TO_ADD || this == AWAIT_AUDIO || this == AWAIT_TRANSLATION

    /** Whether its button sits in the page's bar, which nothing scrolls. */
    val isInBar: Boolean get() = this == AUTHOR || this == NARRATOR || this == AWAIT_AUDIO || this == AWAIT_TRANSLATION
}

/** Where "Compris" is kept. */
interface DiscoveryTipsMemory {
    fun read(): Set<String>
    fun write(understood: Set<String>)
}

/** On this device, beside the app's other small choices. */
private object DeviceTipsMemory : DiscoveryTipsMemory {
    private const val KEY = "discovery-tips-understood"
    private val preferences get() = AppContext.get().getSharedPreferences("shiori", Context.MODE_PRIVATE)
    override fun read(): Set<String> = preferences.getStringSet(KEY, null).orEmpty().toSet()
    override fun write(understood: Set<String>) = preferences.edit().putStringSet(KEY, understood).apply()
}

/**
 * Which bubbles the reader understood, on this device, and the one bubble on screen: a page beside
 * another never shows a second.
 *
 * [memory]: where "Compris" is kept; null keeps it in memory. [delayMillis]: a pause before a bubble
 * comes, for the page to be read first.
 */
@Stable
class DiscoveryTips(
    private val memory: DiscoveryTipsMemory?,
    private val isOn: Boolean = true,
    val delayMillis: Long = 600,
    val mayAskForAlerts: () -> Boolean = { false },
    val askForAlerts: suspend () -> Boolean = { true },
) {
    private var understood by mutableStateOf(memory?.read().orEmpty())

    /** The page whose bubble is on screen. */
    var holder by mutableStateOf<Any?>(null)
        private set

    fun isWanted(tip: DiscoveryTip): Boolean = isOn && tip.memory !in understood

    fun understand(tip: DiscoveryTip) {
        understood = understood + tip.memory
        memory?.write(understood)
    }

    /** Takes the screen for a page's bubble, or says another holds it. */
    fun take(page: Any): Boolean {
        if (holder != null && holder != page) return false
        holder = page
        return true
    }

    fun release(page: Any) {
        if (holder == page) holder = null
    }

    companion object {
        /**
         * The reader's own. Never over the store captures nor in an end-to-end run, which taps the
         * very buttons a bubble would cover.
         */
        val shared: DiscoveryTips by lazy {
            DiscoveryTips(
                DeviceTipsMemory,
                isOn = !Showcase.isOn && !BuildConfig.TEST_BUILD,
                mayAskForAlerts = { PushRegistrar.authorization() == NotificationAuthorization.NOT_DETERMINED },
                askForAlerts = { PushRegistrar.requestPermission() },
            )
        }
    }
}

/**
 * Where the buttons a page's bubbles point at are, written by the buttons themselves and read by
 * the bubble alone: a scroll moves the bubble without drawing the page again.
 */
@Stable
class DiscoveryTipAnchor {
    /** The bubbles that still look for their button: the others cost nothing. */
    var watched by mutableStateOf<Set<DiscoveryTip>>(emptySet())

    /** Those whose button is on the page. */
    var present by mutableStateOf<Set<DiscoveryTip>>(emptySet())
        private set

    /** On the page, in its own coordinates. */
    var frames by mutableStateOf<Map<DiscoveryTip, Rect>>(emptyMap())
        private set

    /** The bubble whose words stopped being true: it leaves. */
    var withdrawn by mutableStateOf<DiscoveryTip?>(null)
        private set

    /** Bumped as a bubble went back into its button, which answers. */
    var answered by mutableIntStateOf(0)

    /** The page the buttons are placed in. */
    internal var page: LayoutCoordinates? = null
        private set
    private val buttons = mutableMapOf<DiscoveryTip, Pair<Any, LayoutCoordinates>>()

    fun place(tip: DiscoveryTip, frame: Rect?) {
        if (frames[tip] != frame) frames = if (frame == null) frames - tip else frames + (tip to frame)
        val isThere = frame != null && !frame.isEmpty
        if (isThere != (tip in present)) present = if (isThere) present + tip else present - tip
    }

    /** Keeps where the button is: the bubble goes back into it. */
    fun withdraw(tip: DiscoveryTip) {
        buttons -= tip
        present = present - tip
        withdrawn = tip
    }

    /** The button laid out, or moved: its place is read from the page's, so a page sliding in moves neither. */
    internal fun follow(tip: DiscoveryTip, button: Any, coordinates: LayoutCoordinates) {
        buttons[tip] = button to coordinates
        read(tip, coordinates)
    }

    /** Unless another button already took the place: a page that changes its layout draws the new one before it lets the old one go. */
    internal fun forget(tip: DiscoveryTip, button: Any) {
        if (buttons[tip]?.first !== button) return
        buttons -= tip
        place(tip, null)
    }

    internal fun followPage(coordinates: LayoutCoordinates) {
        page = coordinates
        buttons.forEach { (tip, button) -> read(tip, button.second) }
    }

    private fun read(tip: DiscoveryTip, coordinates: LayoutCoordinates) {
        val page = page?.takeIf { it.isAttached } ?: return
        if (coordinates.isAttached) place(tip, page.localBoundingBoxOf(coordinates, clipBounds = false))
    }
}

/** The bubbles understood; null stands for [DiscoveryTips.shared]. */
val LocalDiscoveryTips = staticCompositionLocalOf<DiscoveryTips?> { null }

/**
 * The page's anchor, which its buttons write to. Null where no screen shows bubbles: a button marked
 * then does nothing.
 */
val LocalDiscoveryTipAnchor = staticCompositionLocalOf<DiscoveryTipAnchor?> { null }

/** Marks the button a bubble points at. Empty, the button is left alone: what the bubble says is not true of it. */
@Composable
fun Modifier.discoveryTipTarget(tips: List<DiscoveryTip>): Modifier {
    val anchor = LocalDiscoveryTipAnchor.current ?: return this
    val button = remember { Any() }
    // Followed only while a bubble looks for it.
    val isWatched by remember(anchor, tips) { derivedStateOf { tips.any { it in anchor.watched } } }
    // What the bubble says stopped being true: a book awaited, a saga no longer followed.
    val before = remember { mutableListOf<DiscoveryTip>() }
    SideEffect {
        before.filter { it !in tips }.forEach(anchor::withdraw)
        before.clear()
        before += tips
    }
    DisposableEffect(anchor) { onDispose { before.forEach { anchor.forget(it, button) } } }
    val scale = remember { Animatable(1f) }
    val still = reduceMotion()
    val density = LocalDensity.current
    LaunchedEffect(anchor.answered) {
        if (anchor.answered == 0 || !isWatched || still) return@LaunchedEffect
        // A cover or a capsule swells less than an icon.
        val width = tips.firstNotNullOfOrNull { anchor.frames[it] }?.width ?: 0f
        scale.animateTo(if (width > with(density) { 60.dp.toPx() }) 1.05f else 1.2f, tween(140, easing = LinearOutSlowInEasing))
        scale.animateTo(1f, spring(dampingRatio = 0.5f, stiffness = 340f))
    }
    val followed = if (isWatched) Modifier.onGloballyPositioned { at -> tips.forEach { anchor.follow(it, button, at) } } else Modifier
    return then(followed).graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

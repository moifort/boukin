package com.polyforms.shiori.shared.components.molecules

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.layout.RowScope
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.ActionButton
import com.polyforms.shiori.shared.components.styles.ActionFill
import com.polyforms.shiori.shared.components.styles.ActionShape
import com.polyforms.shiori.shared.components.styles.IconGesture
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.actionLabelStyle
import com.polyforms.shiori.shared.components.styles.iconGesture
import com.polyforms.shiori.shared.components.styles.refusalShake
import com.polyforms.shiori.shared.platform.ConfirmationChoice
import com.polyforms.shiori.shared.platform.ConfirmationSheet
import com.polyforms.shiori.shared.platform.MenuEntries
import com.polyforms.shiori.shared.platform.MenuEntry

/**
 * What the "+ Ajouter" of a book the reader does not hold made of it, said in its place by a
 * glass capsule: one action at a time — on the pile, read already, on the wish list, an edition
 * awaited — or the book held already.
 */
sealed interface TakenState {
    data class ToRead(val isAudio: Boolean) : TakenState
    data class Read(val isAudio: Boolean) : TakenState
    data object Wished : TakenState
    data class Awaited(val format: ReleaseFormat) : TakenState

    /** In the library already, in any format: nothing left to take. */
    data object Owned : TakenState

    val title: String
        get() = when (this) {
            is ToRead -> if (isAudio) L("À écouter") else L("À lire")
            is Read -> if (isAudio) L("Écouté") else L("Lu")
            Wished -> L("Envie")
            is Awaited -> if (format == ReleaseFormat.AUDIOBOOK) L("Audio") else L("Traduction")
            Owned -> L("Ajouté")
        }

    /** The icon of the menu's entry that was chosen. */
    val symbol: String
        get() = when (this) {
            is ToRead -> if (isAudio) "headphones" else "bookmark.fill"
            is Read, Owned -> "checkmark"
            Wished -> "bookmark"
            is Awaited -> format.awaitedSymbol
        }

    /** What the capsule's icon does as it appears. */
    val gesture: IconGesture
        get() = when (this) {
            is ToRead, Wished -> IconGesture.SLIP
            is Read, Owned -> IconGesture.HOP
            is Awaited -> IconGesture.SWEEP
        }

    /** Asked before the choice is taken back: what the tap will undo. */
    val undoQuestion: String
        get() = when (this) {
            Wished -> L("Retirer de la liste d'envies ?")
            is ToRead -> if (isAudio) L("Retirer de la pile à écouter ?") else L("Retirer de la pile à lire ?")
            is Read -> if (isAudio) L("Retirer des livres écoutés ?") else L("Retirer des livres lus ?")
            is Awaited -> if (format == ReleaseFormat.AUDIOBOOK) L("Ne plus guetter l'audio ?") else L("Ne plus guetter la traduction ?")
            Owned -> ""
        }

    /** The dialog's red button, as short as it can be. */
    val undoAction: String get() = if (this is Awaited) L("Ne plus guetter") else L("Retirer")

    /** Said by TalkBack. */
    val accessibilityTitle: String
        get() = when (this) {
            is ToRead -> if (isAudio) L("À écouter") else L("À lire")
            is Read -> if (isAudio) L("Écouté") else L("Lu")
            Wished -> L("Dans vos envies")
            is Awaited -> if (format == ReleaseFormat.AUDIOBOOK) L("Audio guetté") else L("Traduction guettée")
            Owned -> L("Déjà dans votre bibliothèque")
        }
}

internal const val ADD_MENU_FOLD_MS = 320L

internal fun addIconOnly(taken: Boolean, round: Boolean, compact: Boolean) = if (taken) compact else round

enum class AddMenuSize(val height: Dp) { CARD(28.dp), PAGE(50.dp) }

/**
 * "+ Ajouter", the one button of a book the reader does not hold, wherever it may be taken. White,
 * it opens the menu of everything the book can become, and the reader picks one thing. Once the
 * choice went through, it turns to glass and says what was done, with the icon of the entry
 * chosen; a second tap asks first, then undoes it and gives "+ Ajouter" back.
 *
 * Where the choice takes the book away (`leaving`), the capsule fills to say how long is left to take
 * it back, which a tap then does at once. Turned down (the closed eye beside it), the button leaves
 * the row: the caller no longer draws it. Nothing it sends needs an answer: the caller says the
 * choice at once and sends it behind, without a ring; refused, the button goes back and shakes.
 */
@Composable
fun AddMenuButton(
    entries: List<MenuEntry>,
    modifier: Modifier = Modifier,
    size: AddMenuSize = AddMenuSize.CARD,
    isRound: Boolean = false,
    done: TakenState? = null,
    isDisabled: Boolean = false,
    refusals: Int = 0,
    onUndo: (() -> Unit)? = null,
    /** "+ Ajouter" in words on glass rather than white: beside a white call to action it does not lead, as on the home's hero beside "Découvrir". */
    isGlass: Boolean = false,
    /** Once a choice was made, its icon alone on a round glass button, its words left to TalkBack: where the row has no room to say them. */
    saysDoneByIcon: Boolean = false,
    /**
     * Set once a choice made here takes the book away: what leaves when the ink has filled the
     * capsule. Null where nothing leaves, a book's own page or what the server says of the book.
     */
    leaving: Hiding? = null,
) {
    var expanded by remember { mutableStateOf(false) }
    var confirmsUndo by remember { mutableStateOf(false) }
    val haptics = LocalHapticFeedback.current
    val first = remember { mutableStateOf(true) }
    LaunchedEffect(done) {
        if (first.value) first.value = false
        else haptics.performHapticFeedback(if (done != null) HapticFeedbackType.Confirm else HapticFeedbackType.ContextClick)
    }
    val height = size.height
    Box(modifier.refusalShake(refusals)) {
        val iconOnly = addIconOnly(done != null, isRound, leaving?.let { !it.showsWord } ?: saysDoneByIcon)
        val isLeaving = done != null && leaving != null
        val white = done == null && !isRound && !isGlass
        ActionButton(
            onClick = {
                when {
                    // Counting down, the tap is the way back itself: no dialog, which would outlast
                    // the time it asks about.
                    isLeaving -> onUndo?.invoke()
                    done != null -> confirmsUndo = true
                    else -> expanded = true
                }
            },
            fill = if (white) ActionFill.WHITE else ActionFill.GLASS,
            shape = if (iconOnly) ActionShape.CIRCLE else ActionShape.CAPSULE,
            height = height,
            isRaised = white && size == AddMenuSize.PAGE,
            enabled = done != null || !isDisabled,
            inert = done != null && onUndo == null,
            contentDescription = done?.accessibilityTitle ?: L("Ajouter"),
            over = Modifier.leavingFill(isLeaving, LeavingDirection.FILLS, leaving),
        ) {
            AnimatedContent(done, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "choice") { choice ->
                var shown by remember { mutableIntStateOf(0) }
                LaunchedEffect(choice) { if (choice != null) shown++ }
                Icon(Symbol(choice?.symbol ?: "plus"), null,
                    Modifier.size(if (size == AddMenuSize.CARD) 13.dp else 20.dp).iconGesture(choice?.gesture, shown),
                    tint = LocalContentColor.current)
            }
            if (!iconOnly) Text(done?.title ?: L("Ajouter"), style = actionLabelStyle(height), color = LocalContentColor.current, maxLines = 1)
        }
        MenuEntries(entries, expanded) { expanded = false }
    }
    if (confirmsUndo && done != null) {
        ConfirmationSheet(done.undoQuestion, listOf(ConfirmationChoice(done.undoAction, destructive = true) { onUndo?.invoke() })) { confirmsUndo = false }
    }
}

/**
 * One of a row's two buttons, "+ Ajouter" or the closed eye, which leaves it while the other counts
 * down: shrunk towards its leading edge as it fades.
 */
@Composable
fun RowScope.AddMenuLeaving(isShown: Boolean, content: @Composable () -> Unit) {
    val origin = TransformOrigin(0f, 0.5f)
    AnimatedVisibility(
        isShown,
        enter = scaleIn(initialScale = 0.6f, transformOrigin = origin) + fadeIn() + expandHorizontally(clip = false),
        exit = scaleOut(targetScale = 0.6f, transformOrigin = origin) + fadeOut() + shrinkHorizontally(clip = false),
        label = "addMenuLeaving",
    ) { content() }
}

/**
 * The barred eye beside "+ Ajouter": one tap turns the book down, its cover going black and
 * white, and the eye widens into « Masqué », which drains; a second tap takes the refusal back.
 */
@Composable
fun NotInterestedToggle(
    isOn: Boolean,
    modifier: Modifier = Modifier,
    size: AddMenuSize = AddMenuSize.CARD,
    /** Not taken back in time: what leaves with the book. */
    hiding: Hiding,
    onToggle: suspend (Boolean) -> Unit,
) {
    ActionToggle(
        isOn = isOn,
        symbol = "eye.slash",
        turnOnLabel = L("Pas intéressé"),
        turnOffLabel = L("Ça m'intéresse finalement"),
        modifier = modifier,
        size = size.height,
        gesture = IconGesture.BLINK,
        hiding = hiding,
        onToggle = onToggle,
    )
}

@Preview(showBackground = true)
@Composable
private fun AddMenuButtonPreview() = PreviewSurface(dark = true) {
    val entries = listOf(MenuEntry.Item(L("À lire"), "bookmark") {})
    Column(Modifier.background(Color.Black).padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        AddMenuButton(entries)
        AddMenuButton(entries, done = TakenState.Wished, onUndo = {})
        AddMenuButton(entries, size = AddMenuSize.PAGE)
        AddMenuButton(entries, size = AddMenuSize.PAGE, done = TakenState.ToRead(isAudio = true), onUndo = {})
        AddMenuButton(entries, size = AddMenuSize.PAGE, done = TakenState.Awaited(ReleaseFormat.BOOK), onUndo = {})
        AddMenuButton(entries, size = AddMenuSize.PAGE, done = TakenState.Wished, onUndo = {}, leaving = Hiding {})
        AddMenuButton(emptyList(), done = TakenState.Owned)
        NotInterestedToggle(false, hiding = Hiding {}) {}
    }
}

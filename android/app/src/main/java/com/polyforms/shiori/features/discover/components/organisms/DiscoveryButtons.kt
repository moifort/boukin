package com.polyforms.shiori.features.discover.components.organisms

import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import com.polyforms.shiori.shared.components.organisms.HiddenTick
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import com.polyforms.shiori.shared.DiscoveryTip
import com.polyforms.shiori.shared.WriteQueue
import com.polyforms.shiori.shared.discoveryTipTarget
import com.polyforms.shiori.shared.components.molecules.AddMenuLeaving
import com.polyforms.shiori.shared.components.molecules.Hiding
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.Discovery
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookMedium
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.molecules.AddMenuButton
import com.polyforms.shiori.shared.components.molecules.AddMenuSize
import com.polyforms.shiori.shared.components.molecules.NotInterestedToggle
import com.polyforms.shiori.shared.components.molecules.TakenState
import com.polyforms.shiori.shared.components.organisms.AddMenuRow
import com.polyforms.shiori.shared.components.organisms.AddMenuSection
import com.polyforms.shiori.shared.components.organisms.addMenuEntries
import com.polyforms.shiori.shared.components.organisms.bookFormat
import com.polyforms.shiori.shared.platform.MenuEntry
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Optional

/** What the server says the reader made of it already: an edition awaited. */
val Discovery.serverMark: DiscoveryMark? get() = if (awaitedEditionId == null) null else DiscoveryMark.Awaited(format)

/**
 * The draft with what its page showed once described: the summary, the genre, the saga, and — for
 * the format the page described — the ISBN, pages and publisher. What the draft says already
 * stands. Without it a suggestion or a prize taken from its page landed with its title and cover
 * alone, the description just read thrown away (2026-12-03).
 */
fun BookDraft.filled(from: Book): BookDraft {
    val described = copy(
        genre = genre ?: from.genre,
        subgenres = subgenres.ifEmpty { from.subgenres },
        synopsis = synopsis ?: from.synopsis,
        firstPublishedIn = firstPublishedIn ?: from.firstPublishedIn,
        series = series ?: from.series,
    )
    // The edition's facts are the described format's: a printed book's ISBN and pages are no
    // recording's.
    if (format != from.format) return described
    return described.copy(
        isbn13 = isbn13 ?: from.isbn13,
        pageCount = pageCount ?: from.pageCount,
        publisher = publisher ?: from.publisher,
    )
}

/**
 * The book as it goes onto the shelf in the format chosen: a recording holds no medium, a printed
 * book the paper one unless it says another. [hidden] is what the menu's « Ne pas partager » says.
 */
fun BookDraft.taken(format: BookFormat, status: ReadingStatus, hidden: Boolean): BookDraft = copy(
    format = format,
    media = if (format == BookFormat.AUDIOBOOK) emptyList() else media.ifEmpty { listOf(BookMedium.PRINT) },
    status = status,
    hidden = hidden,
)

/**
 * The book as it goes onto the wish list from a format's section: the recording, or the book
 * whatever the draft was listed in. A manga wished from « Livre » stays a manga.
 */
fun BookDraft.wished(format: ReleaseFormat): BookDraft = when {
    format == ReleaseFormat.AUDIOBOOK -> copy(format = BookFormat.AUDIOBOOK, media = emptyList())
    this.format == BookFormat.AUDIOBOOK -> copy(format = BookFormat.BOOK, media = listOf(BookMedium.PRINT))
    else -> this
}

/**
 * What the reader decides about a discovery from its "+ Ajouter" and its closed eye: one action at
 * a time, which the same button takes back.
 */
sealed interface DiscoveryChoice {
    /** On the pile, in the format chosen, hidden from friends or not. */
    data class Add(val format: BookFormat, val hidden: Boolean) : DiscoveryChoice

    /** Among the books read, in the format chosen, hidden from friends or not. */
    data class AlreadyRead(val format: BookFormat, val hidden: Boolean) : DiscoveryChoice

    /** Onto the reader's wishlist, in the format chosen. */
    data class Wish(val format: ReleaseFormat) : DiscoveryChoice

    /** The "Envie" capsule pressed: off the wishlist. */
    data object Unwish : DiscoveryChoice

    /** The "Lu" capsule pressed: the book leaves the shelf. */
    data object UndoAlreadyRead : DiscoveryChoice

    /** The "À lire" capsule pressed: the book leaves the pile. */
    data object UndoAdd : DiscoveryChoice
    data class Await(val format: ReleaseFormat) : DiscoveryChoice

    /** An edition awaited given up, from its capsule. */
    data class Unawait(val format: ReleaseFormat) : DiscoveryChoice
    data object NotInterested : DiscoveryChoice

    /** The eye pressed again, or the greyed "Ajouter": the book interests the reader after all. */
    data object Reconsider : DiscoveryChoice
}

/** What a discovery's buttons say of the reader's choice. */
sealed interface DiscoveryMark {
    data class Added(val format: BookFormat) : DiscoveryMark
    data class Read(val format: BookFormat) : DiscoveryMark
    data object Wished : DiscoveryMark
    data class Awaited(val format: ReleaseFormat) : DiscoveryMark

    /** Turned down from the eye: the book goes black and white. */
    data object NotInterested : DiscoveryMark

    /** Said in the "+ Ajouter"'s capsule. */
    val taken: TakenState?
        get() = when (this) {
            is Added -> TakenState.ToRead(isAudio = format == BookFormat.AUDIOBOOK)
            is Read -> TakenState.Read(isAudio = format == BookFormat.AUDIOBOOK)
            Wished -> TakenState.Wished
            is Awaited -> TakenState.Awaited(format)
            NotInterested -> null
        }

    /** What a tap on the capsule sends: the choice taken back. */
    val undo: DiscoveryChoice?
        get() = when (this) {
            is Added -> DiscoveryChoice.UndoAdd
            is Read -> DiscoveryChoice.UndoAlreadyRead
            Wished -> DiscoveryChoice.Unwish
            is Awaited -> DiscoveryChoice.Unawait(format)
            NotInterested -> null
        }
}

/** The two buttons of a discovery that ask the server. */
enum class DiscoveryButton { ADD, EYE }

/**
 * What the reader decided about each discovery, held apart from the views so the home's hero and
 * the page it opens say the same thing.
 */
class DiscoveryChoices(
    /** Its own rather than a page's: a choice made as the page closes still reaches the server. */
    private val scope: CoroutineScope = MainScope(),
) {
    /** The choices made here; a null value is one taken back, over what the server listed. */
    private val marks = mutableStateMapOf<String, Optional<DiscoveryMark>>()

    /** The discoveries whose choice is on its way: the eye waits. */
    val sending = mutableStateMapOf<String, Boolean>()

    /** Bumped each time the server refused a choice: the buttons shake. */
    val refusals = mutableStateMapOf<String, Int>()
    private val writes = WriteQueue(scope)

    /** What the reader made of the discovery: here, else as the server listed it. */
    fun mark(item: Discovery): DiscoveryMark? {
        val local = marks[item.id] ?: return item.serverMark
        return local.orElse(null)
    }

    /** The book taken from here: what the hero's countdown is for, unlike an edition the server already said awaited. */
    fun isTakenHere(item: Discovery): Boolean = marks[item.id]?.orElse(null)?.taken != null

    /** A book offered anew after it had left: what was made of it then no longer stands. */
    fun forgetTaken(id: String) {
        if (marks[id]?.orElse(null)?.taken != null && sending[id] != true) marks.remove(id)
    }

    /** Turned down here: drawn black and white. */
    fun isTurnedDown(item: Discovery): Boolean = mark(item) == DiscoveryMark.NotInterested

    /**
     * Sets the mark a choice leaves at once, as if the server had taken it, and sends it behind:
     * nothing here needs the server's answer, so no button turns. From the "+", the mark waits for
     * the menu to fold back into the button (drawn while it folds, it went unseen). Refused, the
     * mark goes back to what it was and the buttons shake. A choice taken back while it is still on
     * its way, or made over it, is said at once and sent after it.
     *
     * Answers the call on its way, null when the eye found one already.
     */
    fun <Item : Discovery> choose(
        choice: DiscoveryChoice,
        item: Item,
        button: DiscoveryButton,
        mark: DiscoveryMark?,
        ask: suspend (Item, DiscoveryChoice) -> Boolean,
    ): Job? {
        val id = item.id
        if (button == DiscoveryButton.EYE && sending[id] == true) return null
        val before = marks[id]
        sending[id] = true
        val sent = writes.send(id, undoes = button == DiscoveryButton.ADD && mark == null) { ask(item, choice) }
        val waitsForMenu = button == DiscoveryButton.ADD && mark != null
        if (!waitsForMenu) marks[id] = Optional.ofNullable(mark)
        return scope.launch {
            if (waitsForMenu) {
                delay(com.polyforms.shiori.shared.components.molecules.ADD_MENU_FOLD_MS)
                marks[id] = Optional.ofNullable(mark)
            }
            val isRefused = writes.isRefused(sent, id)
            if (!writes.isBusy(id)) sending.remove(id)
            if (isRefused) {
                if (before == null) marks.remove(id) else marks[id] = before
                // The eye shakes by itself.
                if (button == DiscoveryButton.ADD) refusals[id] = (refusals[id] ?: 0) + 1
            }
        }
    }
}

/**
 * What a discovery's "+ Ajouter" offers, on its page and on the home's hero — the menu a friend's
 * book and a large card offer too: a section per format, « Livre » then « Livre audio », each with
 * the pile, the books read, the wish list and the edition to await, as `addMenuEntries` lays them.
 * Each choice names the mark it leaves on the button.
 */
fun discoveryAddEntries(item: Discovery, hidden: HiddenTick, onChoose: (DiscoveryChoice, DiscoveryMark) -> Unit): List<MenuEntry> =
    addMenuEntries(AddMenuSection.of(item.takenFormats, item.wishableFormats, item.awaitableFormats, takesEveryFormat = true), hidden) { row, section ->
        val format = section.format
        val taken = section.taken ?: format.bookFormat
        when (row) {
            AddMenuRow.TAKE -> onChoose(DiscoveryChoice.Add(taken, hidden.isOn), DiscoveryMark.Added(taken))
            AddMenuRow.READ, AddMenuRow.READING -> onChoose(DiscoveryChoice.AlreadyRead(taken, hidden.isOn), DiscoveryMark.Read(taken))
            AddMenuRow.WISH -> onChoose(DiscoveryChoice.Wish(format), DiscoveryMark.Wished)
            AddMenuRow.AWAIT -> onChoose(DiscoveryChoice.Await(format), DiscoveryMark.Awaited(format))
        }
    }

/** How a discovery's "+" is drawn. */
enum class DiscoveryAddLook {
    /** The round "+": on the hero, where the row has no room for words. */
    ROUND,

    /** "+ Ajouter" white, as the page's call to action: on the page, where nothing else leads. */
    FULL,

    /**
     * The home's hero beside the white "Découvrir": "+ Ajouter" on glass; an edition awaited already
     * says so by its icon alone, round; a choice made here in words, filling, the eye gone; turned
     * down, it leaves, the eye alone bringing the book back.
     */
    HERO,
}

/**
 * A discovery's buttons, side by side in whatever row holds them: on its page the white
 * "+ Ajouter" and the closed eye; on the home's hero, which leads with "Découvrir", "+ Ajouter" on
 * glass and the eye — the round "+" where the row has no room for the word. The "+" opens every
 * way to take the book — on the pile or read, in print or as a recording, on the wish list, an
 * edition awaited — and says the one chosen. The eye turns the book down in one tap, black and
 * white: the "+" leaves the row, the eye widens into « Masqué », and a second tap takes it back.
 */
@Composable
fun <Item : Discovery> RowScope.DiscoveryButtons(
    item: Item,
    choices: DiscoveryChoices,
    onChoice: suspend (Item, DiscoveryChoice) -> Boolean,
    look: DiscoveryAddLook = DiscoveryAddLook.ROUND,
    /** Turned down and not taken back in time: the book leaves the hero's line, or its page closes. */
    hiding: Hiding,
    /** Taken and not taken back in time: the book leaves the hero's line. Null on its page, which stays. */
    leaving: Hiding? = null,
) {
    val mark = choices.mark(item)
    val isSending = choices.sending[item.id] == true
    val isTurnedDown = mark == DiscoveryMark.NotInterested
    val isLeaving = leaving != null && choices.isTakenHere(item)
    // The menu offers the recording as one still to come.
    val awaitsRecording = ReleaseFormat.AUDIOBOOK in item.awaitableFormats && ReleaseFormat.AUDIOBOOK !in item.wishableFormats
    // « Ne pas partager », back off once the choice is taken back.
    var hidden by remember(item.id) { mutableStateOf(false) }
    fun choose(choice: DiscoveryChoice, button: DiscoveryButton, left: DiscoveryMark?): Job? =
        choices.choose(choice, item, button, left, onChoice)
    AddMenuLeaving(!isTurnedDown) {
        AddMenuButton(
            entries = discoveryAddEntries(item, HiddenTick(hidden) { hidden = it }) { choice, left -> choose(choice, DiscoveryButton.ADD, left) },
            modifier = Modifier.discoveryTipTarget(
                if (look == DiscoveryAddLook.FULL && mark == null && awaitsRecording) listOf(DiscoveryTip.AWAIT_AUDIO_TO_ADD) else emptyList(),
            ),
            size = AddMenuSize.PAGE,
            isRound = look == DiscoveryAddLook.ROUND,
            done = mark?.taken,
            refusals = choices.refusals[item.id] ?: 0,
            onUndo = {
                hidden = false
                mark?.undo?.let { choose(it, DiscoveryButton.ADD, null) }
            },
            isGlass = look == DiscoveryAddLook.HERO,
            saysDoneByIcon = look != DiscoveryAddLook.FULL,
            leaving = if (isLeaving) leaving else null,
        )
    }
    // Offered while nothing else was chosen: a book taken is not turned down.
    val taken = mark != null && !isTurnedDown
    AddMenuLeaving(!isLeaving) {
        Box(Modifier.graphicsLayer { alpha = if (taken) 0.45f else 1f }) {
            NotInterestedToggle(isOn = isTurnedDown, size = AddMenuSize.PAGE, hiding = hiding) { turnDown ->
                // Waited for: refused, the eye shakes.
                choose(
                    if (turnDown) DiscoveryChoice.NotInterested else DiscoveryChoice.Reconsider,
                    DiscoveryButton.EYE,
                    if (turnDown) DiscoveryMark.NotInterested else null,
                )?.join()
            }
            // Waits while a choice is on its way, without greying, and once something else was chosen: the taps stop here.
            if (isSending || taken) {
                Box(Modifier.matchParentSize().clickable(remember { MutableInteractionSource() }, null) {})
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun DiscoveryButtonsPreview() = PreviewSurface(dark = true) {
    Column(Modifier.background(Color.Black).padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
        // The home's hero: "+ Ajouter" on glass and the eye.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            DiscoveryButtons(DebugFixtures.discoveries.suggestions[0], remember { DiscoveryChoices() }, { _, _ -> true }, look = DiscoveryAddLook.HERO, hiding = Hiding {})
        }
        // The hero without room: the round "+" and the eye.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            DiscoveryButtons(DebugFixtures.discoveries.suggestions[0], remember { DiscoveryChoices() }, { _, _ -> true }, hiding = Hiding {})
        }
        // The page: "+ Ajouter" in full, then the eye.
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            DiscoveryButtons(DebugFixtures.discoveries.suggestions[0], remember { DiscoveryChoices() }, { _, _ -> true }, look = DiscoveryAddLook.FULL, hiding = Hiding {})
        }
    }
}

/** Descriptive facts survive a format change, edition identifiers do not. */
fun BookDraft.carried(target: BookFormat): BookDraft =
    if ((format == BookFormat.AUDIOBOOK) == (target == BookFormat.AUDIOBOOK)) this
    else taken(target, status, hidden).copy(isbn13 = null, pageCount = null, publisher = null)

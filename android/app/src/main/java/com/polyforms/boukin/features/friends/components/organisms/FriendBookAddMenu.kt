package com.polyforms.boukin.features.friends.components.organisms

import com.polyforms.boukin.shared.BookLanguage
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import com.polyforms.boukin.shared.components.organisms.HiddenTick
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.discoveryTipTarget
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.friends.CopiedStatus
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.components.molecules.AddMenuButton
import com.polyforms.boukin.shared.components.molecules.AddMenuSize
import com.polyforms.boukin.shared.components.molecules.EditionWatch
import com.polyforms.boukin.shared.components.molecules.OwnedCapsule
import com.polyforms.boukin.shared.components.molecules.TakenState
import com.polyforms.boukin.shared.components.organisms.AddMenuRow
import com.polyforms.boukin.shared.components.organisms.AddMenuSection
import com.polyforms.boukin.shared.components.organisms.addMenuEntries
import com.polyforms.boukin.shared.components.organisms.bookFormat
import com.polyforms.boukin.shared.platform.MenuEntry

/**
 * The first button of a friend's book hero, where the reader's own book has its next step: "+
 * Ajouter", in a section per format, onto the pile, or among the books read, or onto the wish
 * list — a reader who never listens takes a friend's recording as a book, and a printed book is
 * offered heard once Audible confirms it sells it. Its edition in the app's language may be awaited
 * from here too, one action at a time. Once the reader holds the book it says so, "✓ Ajouté" on
 * glass, and still opens what is left to await.
 */
@Composable
fun FriendBookAddMenu(
    formats: List<BookFormat>,
    owned: Boolean,
    awaitable: List<ReleaseFormat>,
    onAdd: (CopiedStatus, BookFormat, Boolean) -> Unit,
    onAwait: (ReleaseFormat) -> Unit,
    modifier: Modifier = Modifier,
    wished: Boolean = false,
    onWish: (ReleaseFormat) -> Unit = {},
    /** What may be awaited and what is: an edition awaited is the action the "+ Ajouter" says. */
    watch: EditionWatch? = null,
    /** The capsule of an edition awaited pressed: it is given up. */
    onStopAwaiting: (ReleaseFormat) -> Unit = {},
    /** The book's language: its recording is wished for in the app's. */
    language: BookLanguage? = null,
) {
    // « Ne pas partager », back off once the choice is taken back.
    var hidden by remember { mutableStateOf(false) }
    val tick = HiddenTick(hidden) { hidden = it }
    if (owned) {
        // "✓ Ajouté" on glass, which still opens the editions left to await, and takes no tap once none is.
        OwnedCapsule(modifier, AddMenuSize.PAGE, if (awaitable.isEmpty()) emptyList() else bookAddMenu(formats, true, awaitable, wished, tick, onAdd, onWish, onAwait, language = language))
        return
    }
    val done: TakenState? = when {
        wished -> TakenState.Wished
        else -> watch?.offered?.firstOrNull { it in watch.awaited }?.let { TakenState.Awaited(it) }
    }
    AddMenuButton(
        bookAddMenu(formats, false, awaitable, wished, tick, onAdd, onWish, onAwait, language = language),
        modifier.discoveryTipTarget(
            if (done == null && ReleaseFormat.AUDIOBOOK in awaitable && BookFormat.AUDIOBOOK !in formats) listOf(DiscoveryTip.AWAIT_AUDIO_TO_ADD) else emptyList(),
        ),
        size = AddMenuSize.PAGE,
        done = done,
        isDisabled = formats.isEmpty() && awaitable.isEmpty(),
        onUndo = {
            hidden = false
            when (done) {
                TakenState.Wished -> onWish(ReleaseFormat.BOOK)
                is TakenState.Awaited -> onStopAwaiting(done.format)
                else -> Unit
            }
        },
    )
}

/**
 * What a book the reader does not hold may become, a section per format — « Livre », then « Livre
 * audio » — as every "+ Ajouter" draws it (`addMenuEntries`): onto the pile or among the books read,
 * onto the wish list, its edition awaited. A book the reader holds keeps only the editions to await,
 * with no sections, each saying its format. The friend's book hero, a recommendation and
 * Actualités' large cards open these same items. [wishable] are the formats it may be wished for
 * in; by default those it may be taken in, empty where the wish list is a button of its own. [hidden]
 * heads the menu, and what it says goes with the book added.
 */
fun bookAddMenu(
    formats: List<BookFormat>,
    owned: Boolean,
    awaitable: List<ReleaseFormat>,
    wished: Boolean,
    hidden: HiddenTick,
    onAdd: (CopiedStatus, BookFormat, Boolean) -> Unit,
    onWish: (ReleaseFormat) -> Unit,
    onAwait: (ReleaseFormat) -> Unit,
    wishable: List<ReleaseFormat>? = null,
    /** The book's language: see [AddMenuSection.of]. */
    language: BookLanguage? = null,
): List<MenuEntry> {
    if (owned) return awaitable.map { format -> MenuEntry.Item(format.awaitLabel, "binoculars") { onAwait(format) } }
    val sections = AddMenuSection.of(
        taken = formats,
        wishable = wishable ?: formats.map { if (it == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK },
        awaitable = awaitable,
        takesEveryFormat = formats.isNotEmpty(),
        language = language,
    )
    return addMenuEntries(sections, hidden, wished = if (wished) ReleaseFormat.entries.toSet() else emptySet()) { row, section ->
        val taken = section.taken ?: section.format.bookFormat
        when (row) {
            AddMenuRow.TAKE -> onAdd(CopiedStatus.TO_READ, taken, hidden.isOn)
            AddMenuRow.READ, AddMenuRow.READING -> onAdd(CopiedStatus.READ, taken, hidden.isOn)
            AddMenuRow.WISH -> onWish(section.format)
            AddMenuRow.AWAIT -> onAwait(section.format)
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun FriendBookAddMenuPreview() = PreviewSurface(dark = true) {
    Column(Modifier.background(Color.Black).padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        FriendBookAddMenu(listOf(BookFormat.BOOK, BookFormat.AUDIOBOOK), owned = false, awaitable = listOf(ReleaseFormat.AUDIOBOOK), onAdd = { _, _, _ -> }, onAwait = {})
        FriendBookAddMenu(listOf(BookFormat.BOOK), owned = false, awaitable = emptyList(), onAdd = { _, _, _ -> }, onAwait = {}, wished = true)
        FriendBookAddMenu(listOf(BookFormat.BOOK), owned = true, awaitable = emptyList(), onAdd = { _, _, _ -> }, onAwait = {})
    }
}

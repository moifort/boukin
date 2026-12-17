package com.polyforms.shiori.shared.book

import android.content.Intent
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import com.polyforms.shiori.features.listening.ListeningButtonState
import com.polyforms.shiori.features.listening.LocalAudiblePlayer
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.platform.MenuEntries
import com.polyforms.shiori.shared.platform.MenuEntry

/** What a long press on a cover offers. */
sealed interface BookQuickAction {
    /** What the audiobook's play button would do: listen, take up or pause. */
    data class Listen(val state: ListeningButtonState) : BookQuickAction

    /** The audiobook first in the listening order, its status unmoved. */
    data object QueueNext : BookQuickAction

    data class SetStatus(val status: ReadingStatus) : BookQuickAction
    data object ToggleFavorite : BookQuickAction
    data object Rate : BookQuickAction
    data class OpenSeries(val id: String) : BookQuickAction
    data class OpenAuthor(val key: String, val name: String) : BookQuickAction
    data object Remove : BookQuickAction

    /** A friend's book onto the reader's pile: only a friend's menu offers it. */
    data object Take : BookQuickAction
}

/**
 * A cover that opens its book on a tap and its quick actions on a long press, as iOS's context
 * menu: playing an audiobook or queueing it next, the next status, the heart, the stars, its saga
 * and author, sharing, removing. An audiobook the player can play opens on its play button's action
 * and « À la suite », as its page's play button offers them; they take the place of starting or
 * taking it up by status. A finished one keeps « Relire ».
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BookContextMenuBox(
    book: Book,
    onOpen: () -> Unit,
    onAction: ((BookQuickAction) -> Unit)?,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var menuMounted by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val player = LocalAudiblePlayer.current
    Box(
        modifier.combinedClickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onOpen,
            onLongClick = onAction?.let {
                {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    menuMounted = true
                    expanded = true
                }
            },
        ),
    ) {
        content()
        if (onAction != null && menuMounted) {
            val listening = ListeningButtonState.of(book, player)?.takeIf { it != ListeningButtonState.RELISTEN }
            val entries = buildList {
                if (listening != null) {
                    add(MenuEntry.Item(listening.title, listening.symbol) { onAction(BookQuickAction.Listen(listening)) })
                    if (listening != ListeningButtonState.PAUSE) {
                        add(MenuEntry.Item(L("À la suite"), "text.line.first.and.arrowtriangle.forward") { onAction(BookQuickAction.QueueNext) })
                    }
                    add(MenuEntry.Divider)
                }
                when (book.status) {
                    ReadingStatus.TO_READ, ReadingStatus.DROPPED -> if (listening == null) addStart(book, onAction)
                    ReadingStatus.READING -> {
                        add(MenuEntry.Item(L("J'ai fini ce livre"), "checkmark") { onAction(BookQuickAction.SetStatus(ReadingStatus.READ)) })
                        add(MenuEntry.Item(L("Abandonner"), "hand.thumbsdown") { onAction(BookQuickAction.SetStatus(ReadingStatus.DROPPED)) })
                    }
                    ReadingStatus.READ -> add(MenuEntry.Item(L("Relire"), "arrow.counterclockwise") { onAction(BookQuickAction.SetStatus(ReadingStatus.READING)) })
                }
                add(MenuEntry.Item(if (book.favorite) L("Retirer des coups de cœur") else L("Coup de cœur"), if (book.favorite) "heart.slash" else "heart") { onAction(BookQuickAction.ToggleFavorite) })
                add(MenuEntry.Item(L("Noter"), "star") { onAction(BookQuickAction.Rate) })
                add(MenuEntry.Divider)
                book.series?.let { s -> add(MenuEntry.Item(L("Voir la série"), "square.stack") { onAction(BookQuickAction.OpenSeries(s.id)) }) }
                val author = book.authors.firstOrNull()
                val key = book.authorKeys?.firstOrNull()
                if (author != null && key != null) add(MenuEntry.Item(L("Voir l'auteur"), "author") { onAction(BookQuickAction.OpenAuthor(key, author)) })
                add(MenuEntry.Item(L("Partager"), "square.and.arrow.up") {
                    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, com.polyforms.shiori.features.library.ShareMessage.book(book).text)
                    context.startActivity(Intent.createChooser(send, null))
                })
                add(MenuEntry.Divider)
                add(MenuEntry.Item(L("Supprimer"), "trash", destructive = true) { onAction(BookQuickAction.Remove) })
            }
            MenuEntries(entries, expanded) { expanded = false }
        }
    }
}

/** Starting a book of the pile, or taking up one set aside, when no play button stands for it. */
private fun MutableList<MenuEntry>.addStart(book: Book, onAction: (BookQuickAction) -> Unit) {
    val title = when {
        book.status == ReadingStatus.DROPPED -> L("Reprendre la lecture")
        book.format == BookFormat.AUDIOBOOK -> L("Commencer l'écoute")
        else -> L("Commencer la lecture")
    }
    add(MenuEntry.Item(title, "book") { onAction(BookQuickAction.SetStatus(ReadingStatus.READING)) })
}

/**
 * The long press on a cover of the wishlist: "Retirer" in red, which takes it off the list. Null
 * `onDrop` leaves the cover with its tap alone.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun WishContextMenuBox(onOpen: () -> Unit, onDrop: (() -> Unit)?, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    var menuMounted by remember { mutableStateOf(false) }
    val haptics = LocalHapticFeedback.current
    Box(
        modifier.combinedClickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onOpen,
            onLongClick = onDrop?.let {
                {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    menuMounted = true
                    expanded = true
                }
            },
        ),
    ) {
        content()
        if (onDrop != null && menuMounted) {
            MenuEntries(listOf(MenuEntry.Item(L("Retirer"), "bookmark.slash", destructive = true, action = onDrop)), expanded) { expanded = false }
        }
    }
}

/**
 * The long press on a cover of a friend's shelf: nothing that would touch the friend's record — no
 * status, heart, stars or removal. "Ajouter à ma pile" first, unless the reader holds the book
 * already, then where it leads.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun FriendBookContextMenuBox(
    book: Book,
    owned: Boolean,
    onOpen: () -> Unit,
    onAction: (BookQuickAction) -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    var menuMounted by remember { mutableStateOf(false) }
    val haptics = LocalHapticFeedback.current
    Box(
        modifier.combinedClickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onOpen,
            onLongClick = {
                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                menuMounted = true
                expanded = true
            },
        ),
    ) {
        content()
        if (menuMounted) {
            val entries = buildList {
                if (!owned) {
                    add(MenuEntry.Item(L("Ajouter à ma pile"), "plus") { onAction(BookQuickAction.Take) })
                    add(MenuEntry.Divider)
                }
                book.series?.let { s -> add(MenuEntry.Item(L("Voir la série"), "square.stack") { onAction(BookQuickAction.OpenSeries(s.id)) }) }
                val author = book.authors.firstOrNull()
                val key = book.authorKeys?.firstOrNull()
                if (author != null && key != null) add(MenuEntry.Item(L("Voir l'auteur"), "author") { onAction(BookQuickAction.OpenAuthor(key, author)) })
            }
            MenuEntries(entries, expanded) { expanded = false }
        }
    }
}

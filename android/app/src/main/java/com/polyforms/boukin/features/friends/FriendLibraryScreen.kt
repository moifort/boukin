package com.polyforms.boukin.features.friends

import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.authors.AuthorScreen
import com.polyforms.boukin.features.library.components.pages.BookMosaicPage
import com.polyforms.boukin.features.library.components.pages.BookShelfAction
import com.polyforms.boukin.features.library.components.pages.MosaicStatusMenu
import com.polyforms.boukin.features.series.SeriesFriend
import com.polyforms.boukin.features.series.SeriesScreen
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ListSection
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.book.BookQuickAction
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.PushedScrollAwayBar
import com.polyforms.boukin.shared.platform.rememberScrollAwayState
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/**
 * A friend's "Livres", connected: the reader's own "Livres" — the mosaic cut into months, the
 * status menu, the format pills — over the friend's books. A cover opens the friend's read-only
 * page; the long press puts the book on the reader's pile, or leads to its series or its author.
 */
@Composable
fun FriendLibraryScreen(
    friendId: String,
    friendName: String,
    /** What the view opens on, as a rail of the Amis tab asks for the books in progress, the liked ones, the hearted ones, the read ones or the pile. */
    filter: FriendShelfFilter = FriendShelfFilter.All,
    /** Opened from the friend's « Pile à lire » row. */
    opensPile: Boolean = false,
    client: FriendsClient = FriendsClient.live,
) {
    // The view opens on its filter and every format: that query's last first page is read now, so the first frame carries it.
    val model = remember(friendId) {
        FriendShelfListModel<FriendBook>({ it.id }, { it.copy(inLibrary = true) }, "friend-books-$friendId", FriendBook.serializer(), query = "${filter.queryKey}-all")
    }
    var shown by remember { mutableStateOf(filter) }
    var format by remember { mutableStateOf<BookFormat?>(null) }

    /** The formats the friend holds, kept from the pages shown without a format chosen: the pills. */
    var formats by remember { mutableStateOf<List<BookFormat>>(emptyList()) }
    val navigator = currentNavigator
    val scope = rememberCoroutineScope()
    val query = "${shown.queryKey}-${format ?: "all"}"
    val fetch: suspend (String?) -> Pair<List<FriendBook>, Boolean> = { after -> client.libraryPage(friendId, shown, format, after) }

    /** The pills offer every format the books shown so far hold; a format chosen keeps them as they are. */
    fun noteFormats() {
        if (format != null) return
        val held = model.rows.map { it.book.format }.toSet()
        formats = BookFormat.entries.filter { it in held || it in formats }
    }

    LaunchedEffect(query) {
        model.loadOnAppear(query, fetch)
        noteFormats()
    }
    // A cover picked on a book's page is drawn on the way back.
    ReloadsOnWideChange { model.reload(query, fetch) }

    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        BookMosaicPage(
            sections = when {
                model.loadedQuery != query -> emptyList()
                shown.verdict != null -> ListSection.byYear(model.rows.map { it.book }) { it.shelvedAt }
                else -> ListSection.byMonth(model.rows.map { it.book }) { it.shelvedAt }
            },
            formats = formats,
            selectedFormat = format,
            selectedStatus = shown.onlyStatus,
            isLoading = model.loadedQuery != query && model.errorMessage == null,
            errorMessage = if (model.loadedQuery != query || model.rows.isEmpty()) model.errorMessage else null,
            hasMore = model.hasMore,
            loadMoreFailed = model.loadMoreFailed,
            verdict = shown.verdict,
            ownedByReader = { book -> model.rows.firstOrNull { it.id == book.id }?.inLibrary == true },
        ) { action ->
            when (action) {
                is BookShelfAction.OpenBook -> model.rows.firstOrNull { it.id == action.book.id }?.let { row ->
                    navigator.push { FriendBookScreen(friendId, row.id, friendName, onAdded = { model.markOwned(row.id) }, seed = row.book) }
                }
                is BookShelfAction.SelectStatus -> shown = FriendShelfFilter.keeping(action.status)
                is BookShelfAction.SelectFormat -> format = action.format
                // A friend's shelf offers no genre pill.
                is BookShelfAction.SelectGenre -> Unit
                is BookShelfAction.Menu -> when (val quick = action.action) {
                    BookQuickAction.Take -> scope.launch {
                        model.take(action.book.id) { client.addBook(friendId, action.book.id, CopiedStatus.TO_READ, action.book.format, hidden = false) }
                    }
                    // The saga as a friend's saga opens: where the friend stands on it.
                    is BookQuickAction.OpenSeries -> navigator.push { SeriesScreen(quick.id, friend = SeriesFriend(friendId, friendName)) }
                    is BookQuickAction.OpenAuthor -> navigator.push { AuthorScreen(quick.key, quick.name) }
                    else -> Unit
                }
                is BookShelfAction.Reached -> {
                    val index = model.rows.indexOfFirst { it.id == action.id }
                    if (model.hasMore && index >= 0 && model.rows.size - index <= 15) {
                        model.loadMore(fetch)
                        noteFormats()
                    }
                }
                BookShelfAction.LoadMore -> {
                    model.loadMore(fetch)
                    noteFormats()
                }
                BookShelfAction.Refresh -> model.load(query, fetch)
                is BookShelfAction.SelectFavorite -> Unit
            }
        }
        // Opened from the « Pile à lire » row: the list it belongs to, under the title, as the
        // reader's own pile and wishlist « Livres » say it.
        PushedScrollAwayBar(
            bar,
            subtitle = when (shown) {
                FriendShelfFilter.Liked -> L("%@ a aimé", friendName)
                FriendShelfFilter.Loved -> L("Coups de cœur")
                else -> if (opensPile && shown.onlyStatus == ReadingStatus.TO_READ) L("Pile à lire") else null
            },
        ) {
            if (shown.showsStatusMenu) MosaicStatusMenu(shown.onlyStatus) { shown = FriendShelfFilter.keeping(it) }
        }
    }
    model.addFailed?.let { BoukinAlert(L("Ajout impossible"), it, onDismiss = { model.addFailed = null }) }
}

/** What the filter is called in the key of its cached first page. */
private val FriendShelfFilter.queryKey: String
    get() = when (this) {
        FriendShelfFilter.All -> "all"
        is FriendShelfFilter.Status -> status.name
        FriendShelfFilter.Liked -> "liked"
        FriendShelfFilter.Loved -> "loved"
    }

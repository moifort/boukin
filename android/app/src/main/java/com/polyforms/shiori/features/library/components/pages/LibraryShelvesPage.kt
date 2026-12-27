package com.polyforms.shiori.features.library.components.pages

import com.polyforms.shiori.features.library.ShareList
import com.polyforms.shiori.features.library.ShareListSummary
import com.polyforms.shiori.features.library.SharedBook
import com.polyforms.shiori.features.library.components.organisms.ShareListTiles
import androidx.compose.ui.platform.testTag
import com.polyforms.shiori.shared.platform.pageEndRoom

import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.features.authors.FollowedAuthor
import com.polyforms.shiori.features.home.components.organisms.PosterRow
import com.polyforms.shiori.features.home.components.organisms.PosterRowItem
import com.polyforms.shiori.features.library.BookShelf
import com.polyforms.shiori.features.library.LibraryShelves
import com.polyforms.shiori.features.library.components.organisms.GenreTileGrid
import com.polyforms.shiori.features.library.components.organisms.LibraryLink
import com.polyforms.shiori.features.library.components.organisms.LibraryLinkRows
import com.polyforms.shiori.features.library.shelfLabel
import com.polyforms.shiori.features.narrators.NarratorRow
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.FollowedSeries
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.book.BookQuickAction
import com.polyforms.shiori.shared.book.PosterLabel
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.molecules.FilterPill
import com.polyforms.shiori.shared.components.molecules.FilterPills
import com.polyforms.shiori.shared.components.molecules.ReplacedOnSwitch
import com.polyforms.shiori.shared.components.molecules.RowHeader
import com.polyforms.shiori.shared.components.molecules.RowHeaderStyle
import kotlinx.coroutines.launch
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Row
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

sealed interface LibraryShelvesAction {
    data class OpenBook(val book: Book) : LibraryShelvesAction
    data class OpenShelf(val shelf: BookShelf) : LibraryShelvesAction
    data object OpenSeriesShelf : LibraryShelvesAction
    data class OpenSeries(val series: FollowedSeries) : LibraryShelvesAction
    data object OpenAuthors : LibraryShelvesAction
    data class OpenAuthor(val author: FollowedAuthor) : LibraryShelvesAction
    data object OpenNarrators : LibraryShelvesAction
    data class OpenNarrator(val narrator: NarratorRow) : LibraryShelvesAction
    data object OpenInfluencers : LibraryShelvesAction
    data object OpenWishlist : LibraryShelvesAction
    data class OpenGenre(val genre: BookGenre) : LibraryShelvesAction
    data class Share(val list: ShareList) : LibraryShelvesAction
    data class SelectFormat(val format: BookFormat?) : LibraryShelvesAction
    data class Menu(val book: Book, val action: BookQuickAction) : LibraryShelvesAction
    data object Refresh : LibraryShelvesAction
}

/** The Library's first page: rails of covers under pills, then the genres and the lists to send a friend. A genre tile opens "Livres" on its genre. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryShelvesPage(
    shelves: LibraryShelves,
    formats: List<BookFormat>,
    selectedFormat: BookFormat?,
    isLoading: Boolean,
    errorMessage: String?,
    /** The pill the rails drawn are those of, which trails the pill chosen while a view never shown is on its way. */
    shownFilter: String = "",
    isSwitching: Boolean = false,
    onAction: suspend (LibraryShelvesAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: LibraryShelvesAction) {
        scope.launch { onAction(action) }
    }
    var refreshing by remember { mutableStateOf(false) }
    PullToRefreshBox(refreshing, onRefresh = {
        refreshing = true
        scope.launch {
            onAction(LibraryShelvesAction.Refresh)
            refreshing = false
        }
    }, Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = pageEndRoom()), verticalArrangement = Arrangement.spacedBy(30.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                // The tab's root draws its name in the bar that scrolls away, with the avatar.
                Spacer(Modifier.statusBarsPadding().height(64.dp))
                LibraryLinkRows(
                    showsSeries = true,
                    showsAuthors = true,
                    showsNarrators = shelves.narrators.isNotEmpty(),
                    showsInfluencers = shelves.showsInfluencers,
                ) { link ->
                    send(
                        when (link) {
                            LibraryLink.BOOKS -> LibraryShelvesAction.OpenShelf(BookShelf.ALL)
                            LibraryLink.SERIES -> LibraryShelvesAction.OpenSeriesShelf
                            LibraryLink.AUTHORS -> LibraryShelvesAction.OpenAuthors
                            LibraryLink.NARRATORS -> LibraryShelvesAction.OpenNarrators
                            LibraryLink.INFLUENCERS -> LibraryShelvesAction.OpenInfluencers
                            LibraryLink.PILE -> LibraryShelvesAction.OpenShelf(BookShelf.TO_READ)
                            LibraryLink.WISHLIST -> LibraryShelvesAction.OpenWishlist
                        },
                    )
                }
                if (formats.size > 1) {
                    FilterPills(formats.map { FilterPill(it.name, it.shelfLabel) }, selectedFormat?.name, { id ->
                        send(LibraryShelvesAction.SelectFormat(id?.let { BookFormat.valueOf(it) }))
                    })
                }
            }
            // Another pill is another set of rails: they dim while it loads, then give way in one beat.
            ReplacedOnSwitch(shownFilter, isSwitching, spacing = 30.dp) {
                when {
                    shelves.isEmpty -> Box(Modifier.fillMaxWidth().padding(top = 60.dp), contentAlignment = Alignment.Center) {
                        when {
                            isLoading -> CircularProgressIndicator()
                            errorMessage != null -> FailureState(L("Bibliothèque indisponible"), errorMessage) { onAction(LibraryShelvesAction.Refresh) }
                            else -> EmptyState(
                                "book.pages",
                                L("Votre bibliothèque est vide"),
                                L("Scannez la couverture d'un livre pour commencer."),
                            )
                        }
                    }
                    else -> {
                        // "Récemment" is the head of "Livres", both newest shelved first: its header opens the whole list, as the wish list's do.
                        BookRail(BookShelf.RECENT, shelves.recent, PosterLabel.Context.RECENT, ::send, opens = BookShelf.ALL)
                        // The pile is a row at the top, not a rail.
                        BookRail(BookShelf.LOVED, shelves.favorites, PosterLabel.Context.LOVED_BY_YEAR, ::send)
                        if (shelves.genres.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                RowHeader(L("Par genre"), Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE)
                                GenreTileGrid(shelves.genres) { send(LibraryShelvesAction.OpenGenre(it)) }
                            }
                        }
                        if (shelves.shareLists.isNotEmpty()) {
                            Column(Modifier.testTag("library-share-lists"), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                RowHeader(L("À partager"), Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE)
                                ShareListTiles(shelves.shareLists) { send(LibraryShelvesAction.Share(it)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Rail(title: String, onOpen: () -> Unit, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RowHeader(title, Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE, action = onOpen)
        content()
    }
}

@Composable
private fun BookRail(shelf: BookShelf, books: List<Book>, context: PosterLabel.Context, send: (LibraryShelvesAction) -> Unit, title: String = shelf.title, opens: BookShelf? = null) {
    if (books.isEmpty()) return
    Rail(title, { send(LibraryShelvesAction.OpenShelf(opens ?: shelf)) }) {
        PosterRow(
            books.map { PosterRowItem(it, PosterLabel.of(it, context)) },
            onMenu = { book, action -> send(LibraryShelvesAction.Menu(book, action)) },
        ) { send(LibraryShelvesAction.OpenBook(it)) }
    }
}

@Preview(showBackground = true)
@Composable
private fun LibraryShelvesPagePreview() = PreviewSurface {
    LibraryShelvesPage(
        shelves = com.polyforms.shiori.features.library.LibraryShelves(
            formats = listOf(com.polyforms.shiori.shared.BookFormat.BOOK, com.polyforms.shiori.shared.BookFormat.MANGA),
            recent = DebugFixtures.reading,
            toRead = DebugFixtures.toRead,
            series = DebugFixtures.followedSeries,
            authors = listOf(DebugFixtures.author),
            shareLists = listOf(
                ShareListSummary(ShareList.WISHLIST, 6, DebugFixtures.toRead.map { SharedBook(it.coverURL) }),
                ShareListSummary(ShareList.READ_LAST_YEAR, 42, DebugFixtures.reading.map { SharedBook(it.coverURL) }),
            ),
        ),
        formats = listOf(com.polyforms.shiori.shared.BookFormat.BOOK, com.polyforms.shiori.shared.BookFormat.MANGA),
        selectedFormat = null,
        isLoading = false,
        errorMessage = null,
    ) {}
}

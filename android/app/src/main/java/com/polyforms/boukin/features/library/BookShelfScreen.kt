package com.polyforms.boukin.features.library

import com.polyforms.boukin.features.wishlist.WishlistClient
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.library.components.pages.BookMosaicPage
import com.polyforms.boukin.features.library.components.pages.BookShelfAction
import com.polyforms.boukin.features.library.components.pages.MosaicStatusMenu
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.PushedScrollAwayBar
import com.polyforms.boukin.shared.platform.ReloadsOnDataChange
import com.polyforms.boukin.shared.platform.rememberScrollAwayState
import com.polyforms.boukin.shared.platform.currentNavigator

/**
 * "Livres", connected: owns its view model, pushes the books it opens, carries out the long press,
 * and offers to send "Coups de cœur" from its bar. Every shelf of the reader's books opens here, narrowed to its status or its
 * favourites: [shelf] is the one it was opened from, whose status or favourites the menu starts on;
 * [status] overrides its status.
 */
@Composable
fun BookShelfScreen(
    shelf: BookShelf = BookShelf.ALL,
    view: ShelvesView = ShelvesView(),
    status: ReadingStatus? = null,
    formats: List<BookFormat> = emptyList(),
    genres: List<com.polyforms.boukin.shared.BookGenre> = emptyList(),
    client: LibraryClient = LibraryClient.live,
) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { BookShelfViewModel(client, scope, view, status ?: shelf.status, shelf.favorite, formats, genres) }
    val navigator = currentNavigator
    fun open(destination: LibraryDestination) = navigator.push { LibraryDestinationScreen(destination, client) }
    val quick = rememberBookQuickActions(client, ::open)

    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    ReloadsOnDataChange { viewModel.load(keepingDepth = true) }

    val handle: suspend (BookShelfAction) -> Unit = { action ->
        when (action) {
            is BookShelfAction.OpenBook -> open(LibraryDestination.BookPage(action.book))
            is BookShelfAction.SelectStatus -> viewModel.select(action.status)
            is BookShelfAction.SelectFavorite -> viewModel.select(action.favorite)
            is BookShelfAction.SelectFormat -> viewModel.select(action.format)
            is BookShelfAction.SelectGenre -> viewModel.select(action.genre)
            is BookShelfAction.Menu -> quick(action.book, action.action)
            is BookShelfAction.Reached -> viewModel.prefetchIfNeeded(action.id)
            BookShelfAction.LoadMore -> viewModel.loadMore()
            BookShelfAction.Refresh -> viewModel.load()
        }
    }

    val bar = rememberScrollAwayState()
    DiscoveryTipHost(listOf(DiscoveryTip.LONG_PRESS), Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        BookMosaicPage(
            viewModel.sections,
            viewModel.shownFormats,
            viewModel.query.view.format,
            viewModel.query.status,
            viewModel.isLoading,
            viewModel.errorMessage,
            viewModel.hasMore,
            viewModel.loadMoreFailed,
            genres = viewModel.shownGenres,
            selectedGenre = viewModel.query.view.genre,
            title = viewModel.title,
            favorite = viewModel.query.favorite,
            onAction = handle,
        )
        PushedScrollAwayBar(bar) {
            // Offered on the hearted books alone, while a filter, not the list, is what empties the page.
            // A book given up on is never in the list.
            val narrowed = viewModel.query.view
            if (viewModel.query.favorite && viewModel.query.status != ReadingStatus.DROPPED &&
                (viewModel.sections.isNotEmpty() || narrowed.genre != null || narrowed.format != null)
            ) {
                ShareListButton(ShareList.LOVED, client = ShareListClient.of(client, WishlistClient.live))
            }
            MosaicStatusMenu(
                viewModel.query.status,
                favorite = viewModel.query.favorite,
                onFavorite = { viewModel.select(it) },
                // The genres take the pills: the formats come here.
                formats = if (viewModel.shownGenres.size > 1) viewModel.shownFormats else emptyList(),
                selectedFormat = viewModel.query.view.format,
                onFormat = { viewModel.select(it) },
            ) { viewModel.select(it) }
        }
    }
}

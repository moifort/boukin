package com.polyforms.shiori.features.library

import com.polyforms.shiori.features.wishlist.WishlistApi
import com.polyforms.shiori.features.wishlist.WishlistClient
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.shared.platform.ReloadsOnNotice
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.series.SeriesOpening
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.platform.ScrollAwayBar
import com.polyforms.shiori.shared.platform.rememberScrollAwayState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.library.components.pages.LibraryShelvesAction
import com.polyforms.shiori.features.library.components.pages.LibraryShelvesPage
import com.polyforms.shiori.features.narrators.NarratorDestination
import com.polyforms.shiori.features.series.SeriesRequest
import com.polyforms.shiori.features.series.SeriesShelfFilter
import com.polyforms.shiori.shared.SeriesState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.currentNavigator

/** The Library's shelves, connected: opens whatever they link to. */
@Composable
fun LibraryShelvesScreen(
    client: LibraryClient = LibraryClient.live,
    libraryRequest: LibraryRequest? = null,
    seriesRequest: SeriesRequest? = null,
    onRequestTaken: () -> Unit = {},
) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { LibraryShelvesViewModel(client, scope) }
    val navigator = currentNavigator
    fun open(destination: LibraryDestination) = navigator.push { LibraryDestinationScreen(destination, client) }
    val quick = rememberBookQuickActions(client, ::open)

    // The list whose message the share sheet shows.
    var sharing by remember { mutableStateOf<ShareList?>(null) }

    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    ReloadsOnDataChange { viewModel.load() }
    // "Idées cadeaux" counts the wishes and the editions out.
    ReloadsOnNotice(WishlistApi.didChange) { viewModel.load() }
    ReloadsOnNotice(AwaitedApi.didChange) { viewModel.load() }
    LaunchedEffect(libraryRequest) {
        val asked = libraryRequest ?: return@LaunchedEffect
        onRequestTaken()
        navigator.popToRoot()
        LibraryDestination.of(asked)?.let(::open)
    }
    LaunchedEffect(seriesRequest) {
        val asked = seriesRequest ?: return@LaunchedEffect
        onRequestTaken()
        navigator.popToRoot()
        open(LibraryDestination.SeriesShelf(if (asked.state == SeriesState.IN_PROGRESS) SeriesShelfFilter.IN_PROGRESS else SeriesShelfFilter.ALL))
    }

    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Shiori.colors.groupedBackground).nestedScroll(bar.connection)) {
        LibraryShelvesPage(
            viewModel.shelves,
            viewModel.formats,
            viewModel.view.format,
            viewModel.isLoading,
            viewModel.errorMessage,
            shownFilter = viewModel.shownView.cacheKey,
            isSwitching = viewModel.isSwitching,
        ) { action ->
            when (action) {
                is LibraryShelvesAction.OpenBook -> open(LibraryDestination.BookPage(action.book))
                is LibraryShelvesAction.OpenShelf -> open(LibraryDestination.Shelf(action.shelf, viewModel.view, formats = viewModel.formats, genres = viewModel.shelves.genres.map { it.genre }))
                LibraryShelvesAction.OpenSeriesShelf -> open(LibraryDestination.SeriesShelf())
                is LibraryShelvesAction.OpenSeries -> open(LibraryDestination.Series(action.series.seriesId, SeriesOpening.of(action.series)))
                LibraryShelvesAction.OpenAuthors -> open(LibraryDestination.Authors())
                is LibraryShelvesAction.OpenAuthor -> open(LibraryDestination.Author(AuthorDestination(action.author)))
                LibraryShelvesAction.OpenNarrators -> open(LibraryDestination.Narrators())
                is LibraryShelvesAction.OpenNarrator -> open(LibraryDestination.Narrator(NarratorDestination(action.narrator.key, action.narrator.name)))
                LibraryShelvesAction.OpenInfluencers -> open(LibraryDestination.Influencers)
                LibraryShelvesAction.OpenWishlist -> open(LibraryDestination.Wishlist)
                // A genre tile opens "Livres" on its genre, its pill chosen.
                is LibraryShelvesAction.OpenGenre -> open(
                    LibraryDestination.Shelf(
                        BookShelf.ALL,
                        viewModel.view.copy(genre = action.genre),
                        formats = viewModel.formats,
                        genres = viewModel.shelves.genres.map { it.genre },
                    ),
                )
                is LibraryShelvesAction.Share -> sharing = action.list
                is LibraryShelvesAction.SelectFormat -> viewModel.select(action.format)
                is LibraryShelvesAction.Menu -> quick(action.book, action.action)
                LibraryShelvesAction.Refresh -> viewModel.load()
            }
        }
        // The tab's root carries the avatar, as the home does.
        ScrollAwayBar(L("Bibliothèque"), bar)
    }
    sharing?.let { ShareListScreen(it, { sharing = null }, ShareListClient.of(client, WishlistClient.live)) }
}

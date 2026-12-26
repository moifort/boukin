package com.polyforms.shiori.features.influencers

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.shiori.features.authors.components.pages.PersonShelfAction
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.influencers.components.pages.InfluencerShelfAction
import com.polyforms.shiori.features.influencers.components.pages.InfluencerShelfPage
import com.polyforms.shiori.features.library.LibraryClient
import com.polyforms.shiori.features.library.LibraryDestination
import com.polyforms.shiori.features.library.LibraryDestinationScreen
import com.polyforms.shiori.features.library.rememberBookQuickActions
import com.polyforms.shiori.features.wishlist.WishlistApi
import com.polyforms.shiori.features.wishlist.rememberWishlistActions
import com.polyforms.shiori.shared.DataChanges
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.PushedScrollAwayBar
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ReloadsOnNotice
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.platform.rememberScrollAwayState

/** The Library's list of influencers, connected as the authors' and the narrators' are: an account or a book pushed, the long press carried out. */
@Composable
fun InfluencerShelfScreen(client: InfluencersClient = InfluencersClient.live, library: LibraryClient = LibraryClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember { influencerListViewModel(client, scope) }
    val navigator = currentNavigator
    fun open(destination: LibraryDestination) = navigator.push { LibraryDestinationScreen(destination, library) }
    val quick = rememberBookQuickActions(library, ::open)
    val wishlistAction = rememberWishlistActions()

    LaunchedEffect(Unit) { viewModel.loadOnAppear() }
    ReloadsOnDataChange { viewModel.load() }
    ReloadsOnNotice(WishlistApi.didChange) { viewModel.load() }
    ReloadsOnNotice(AwaitedApi.didChange) { viewModel.load() }
    ReloadsOnNotice(DataChanges.portraitsFound) { viewModel.load() }

    val bar = rememberScrollAwayState()
    Box(Modifier.fillMaxSize().background(Shiori.colors.groupedBackground).nestedScroll(bar.connection)) {
        InfluencerShelfPage(viewModel.people, viewModel.order, viewModel.isLoading, viewModel.errorMessage) { action ->
            when (action) {
                is InfluencerShelfAction.Shelf -> when (val asked = action.action) {
                    is PersonShelfAction.OpenPerson -> open(LibraryDestination.Influencer(InfluencerDestination(asked.person.handle)))
                    is PersonShelfAction.OpenBook -> open(LibraryDestination.BookPage(asked.book))
                    is PersonShelfAction.Order -> viewModel.show(asked.order)
                    is PersonShelfAction.Menu -> quick(asked.book, asked.action)
                    is PersonShelfAction.Reached -> viewModel.prefetchIfNeeded(asked.id)
                    PersonShelfAction.LoadMore -> viewModel.loadMore()
                    PersonShelfAction.Refresh -> viewModel.load()
                }
                is InfluencerShelfAction.Wishlist -> wishlistAction(action.action)
            }
        }
        PushedScrollAwayBar(bar)
    }
}

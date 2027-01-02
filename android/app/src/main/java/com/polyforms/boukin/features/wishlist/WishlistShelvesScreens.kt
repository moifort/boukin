package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.shared.pills
import com.polyforms.boukin.features.library.ShareList
import com.polyforms.boukin.features.library.ShareListButton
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.discover.AwaitedEditionScreen
import com.polyforms.boukin.features.influencers.Recommender
import com.polyforms.boukin.features.influencers.RecommenderPortrait
import com.polyforms.boukin.features.influencers.rememberRecommenderOpener
import com.polyforms.boukin.features.wishlist.components.pages.WishlistBooksAction
import com.polyforms.boukin.features.wishlist.components.pages.WishlistBooksFilterMenu
import com.polyforms.boukin.features.wishlist.components.pages.WishlistBooksPage
import com.polyforms.boukin.features.wishlist.components.pages.WishlistFormatMenu
import com.polyforms.boukin.features.wishlist.components.pages.WishlistSeriesAction
import com.polyforms.boukin.features.wishlist.components.pages.WishlistSeriesPage
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ScrollAwayBar
import com.polyforms.boukin.shared.platform.currentNavigator
import com.polyforms.boukin.shared.platform.rememberScrollAwayState
import kotlinx.coroutines.launch

/**
 * The wishlist's "Livres", connected: the list the wishlist screen loaded, narrowed here by whether a
 * book can be had, genre and way in; a cover opens its page. Given a saga, it shows that saga's books alone,
 * without filters.
 */
@Composable
fun WishlistBooksScreen(
    viewModel: WishlistViewModel,
    series: String? = null,
    /** A section's header opens it narrowed to what that section holds, and to the genre the list's pills hold. */
    initialGenre: BookGenre? = null,
    initialAvailability: WishlistAvailability? = null,
    initialOrder: WishlistOrder = WishlistOrder.ADDED,
) {
    val scope = rememberCoroutineScope()
    val navigator = currentNavigator
    val bar = rememberScrollAwayState()
    var genre by remember { mutableStateOf(if (series == null) initialGenre else null) }
    var source by remember { mutableStateOf<WishlistSource?>(null) }
    var availability by remember { mutableStateOf(if (series == null) initialAvailability else null) }
    var order by remember { mutableStateOf(if (series == null) initialOrder else WishlistOrder.ADDED) }
    val base = series?.let { viewModel.wishlist.narrowed(series = it) } ?: viewModel.wishlist
    // What the menu and "Disponibles" leave, before the genre.
    fun filtered(): Wishlist = base.narrowed(source).narrowed(availability)
    // The pills: the genres left once the other filters are picked.
    fun genres(): List<BookGenre> = if (series == null) filtered().genres.pills(genre) else emptyList()
    // A genre the new filters leave no book in lets go, as the list's does.
    fun dropGenreLeftOut() {
        genre?.let { if (it !in filtered().genres) genre = null }
    }
    // Opened from a section, the list's genre may hold nothing of it; or its last book was taken off,
    // here or on the page it opened.
    LaunchedEffect(viewModel.wishlist) { dropGenreLeftOut() }
    val openRecommender = rememberRecommenderOpener(remember { RecommenderPortrait() })
    val onAction: suspend (WishlistBooksAction) -> Unit = { action ->
        when (action) {
            is WishlistBooksAction.Open -> when (val entry = action.entry) {
                is WishlistEntry.OfWish -> navigator.push { WishScreen(entry.wish) }
                is WishlistEntry.OfEdition -> navigator.push { AwaitedEditionScreen(entry.edition) }
            }
            is WishlistBooksAction.Drop -> when (val entry = action.entry) {
                is WishlistEntry.OfWish -> viewModel.remove(entry.wish)
                is WishlistEntry.OfEdition -> viewModel.stopAwaiting(entry.edition)
            }
            is WishlistBooksAction.SelectGenre -> genre = action.genre
            is WishlistBooksAction.SelectSource -> {
                source = action.source
                dropGenreLeftOut()
            }
            is WishlistBooksAction.SelectAvailability -> {
                availability = action.availability
                dropGenreLeftOut()
            }
            is WishlistBooksAction.SelectOrder -> order = action.order
            is WishlistBooksAction.OpenAccount -> openRecommender(Recommender.named(action.name, Recommender.friendsKept))
            WishlistBooksAction.Refresh -> viewModel.load()
        }
    }
    // Offered while something cannot be had yet, or it is on.
    val offersAvailable = series == null && (availability == WishlistAvailability.AVAILABLE || base.awaited.any { it.availability != WishlistAvailability.AVAILABLE })
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        WishlistBooksPage(
            filtered().narrowed(null, genre).sections(order),
            genres(),
            genre,
            availability,
            offersAvailable,
            emptyMessage = if (base.entries.isEmpty() && !viewModel.isLoading) L("Les livres que vous voulez lire apparaîtront ici.") else null,
            isLoading = viewModel.isLoading,
            errorMessage = viewModel.errorMessage,
            onAction = onAction,
        )
        ScrollAwayBar(
            series ?: L("Livres"),
            bar,
            showsAccount = false,
            onBack = { navigator.pop() },
            // Three pages are titled « Livres »: the list they belong to, under it. A saga's page says it too.
            subtitle = L("Liste d'envies"),
            pinned = {
                if (series == null) {
                    // "Idées cadeaux" sent from beside the filter: only the reader's whole list offers
                    // it, once it holds a book a friend can buy.
                    if (base.hasGiftIdeas) ShareListButton(ShareList.WISHLIST)
                    WishlistBooksFilterMenu(
                        base.sources,
                        source,
                        // "Conseillé par" while the list holds a book someone recommended.
                        orders = if (base.recommended.isEmpty()) emptyList() else WishlistOrder.entries,
                        selectedOrder = order,
                    ) { action -> scope.launch { onAction(action) } }
                }
            },
        )
    }
}

/** The wishlist's "Séries", connected: a saga opens its books. */
@Composable
fun WishlistSeriesScreen(
    viewModel: WishlistViewModel,
    /** Opened from the list, narrowed to the genre its pills hold. */
    initialGenre: BookGenre? = null,
) {
    val navigator = currentNavigator
    val bar = rememberScrollAwayState()
    var genre by remember { mutableStateOf(initialGenre) }
    var format by remember { mutableStateOf<BookFormat?>(null) }
    fun genres(): List<BookGenre> = viewModel.wishlist.narrowed(format, null).genres.pills(genre)
    Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground).nestedScroll(bar.connection)) {
        WishlistSeriesPage(viewModel.wishlist.narrowed(format, genre).series, genres(), genre, isLoading = viewModel.isLoading, selectedFormat = format) { action ->
            when (action) {
                is WishlistSeriesAction.Open -> navigator.push { WishlistBooksScreen(viewModel, series = action.series.name) }
                is WishlistSeriesAction.SelectGenre -> genre = action.genre
                WishlistSeriesAction.Refresh -> viewModel.load()
            }
        }
        ScrollAwayBar(
            L("Séries"),
            bar,
            showsAccount = false,
            onBack = { navigator.pop() },
            // The list it belongs to under the title, as its « Livres » says it.
            subtitle = L("Liste d'envies"),
            pinned = {
                WishlistFormatMenu(viewModel.wishlist.formats, format) {
                    format = it
                    genre?.let { picked -> if (picked !in genres()) genre = null }
                }
            },
        )
    }
}

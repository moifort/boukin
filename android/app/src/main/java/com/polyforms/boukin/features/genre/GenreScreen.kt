package com.polyforms.boukin.features.genre

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.boukin.features.authors.AuthorWorkScreen
import com.polyforms.boukin.features.discover.AwardWinnerScreen
import com.polyforms.boukin.features.discover.ReleaseItem
import com.polyforms.boukin.features.discover.Suggestion
import com.polyforms.boukin.features.genre.components.pages.GenreAction
import com.polyforms.boukin.features.genre.components.pages.GenrePage
import com.polyforms.boukin.features.library.LibraryClient
import com.polyforms.boukin.features.library.LibraryDestination
import com.polyforms.boukin.features.library.LibraryDestinationScreen
import com.polyforms.boukin.features.library.PileBooksScreen
import com.polyforms.boukin.features.library.ShelvesView
import com.polyforms.boukin.features.library.rememberBookQuickActions
import com.polyforms.boukin.features.news.NewsCard
import com.polyforms.boukin.features.news.NewsClient
import com.polyforms.boukin.features.news.components.pages.NewsAction
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ReloadsOnDataChange
import com.polyforms.boukin.shared.platform.ScrollAwayBar
import com.polyforms.boukin.shared.platform.currentNavigator
import com.polyforms.boukin.shared.platform.rememberScrollAwayState

/** A genre's page, connected: opened from a genre to explore of « Genres lus ». */
@Composable
fun GenreScreen(genre: BookGenre, client: GenreClient = GenreClient.live, cards: NewsClient = NewsClient.live) {
    val scope = rememberCoroutineScope()
    val viewModel = remember(genre) { GenreViewModel(genre, client, cards, scope) }
    val navigator = currentNavigator
    val bar = rememberScrollAwayState()
    fun open(destination: LibraryDestination) = navigator.push { LibraryDestinationScreen(destination) }
    val quick = rememberBookQuickActions(LibraryClient.live, ::open)
    LaunchedEffect(genre) { if (viewModel.content.offers == null) viewModel.load() }
    ReloadsOnDataChange { viewModel.load() }

    /** What a popular book's card asks, answered as Découvrir does. */
    suspend fun handle(action: NewsAction) {
        val acts = viewModel.cards
        when (action) {
            is NewsAction.Open -> (action.card as? NewsCard.Discovery)?.let { card -> navigator.push { PopularBookScreen(card.suggestion) } }
            is NewsAction.Add -> acts.add(action.card, action.status, action.format, action.hidden)
            is NewsAction.AwaitEdition -> acts.awaitEdition(action.card, action.format)
            is NewsAction.Wish -> acts.wish(action.card, action.format)
            is NewsAction.Unwish -> acts.unwish(action.card)
            is NewsAction.Undo -> acts.undo(action.card, action.isWished)
            is NewsAction.Dismiss -> acts.dismiss(action.card)
            is NewsAction.Reconsider -> acts.reconsider(action.card)
            is NewsAction.Hide -> acts.setHidden(true, action.card)
            // Découvrir's own: no popular book's card asks for them.
            is NewsAction.OpenLibrary, is NewsAction.OpenPerson, is NewsAction.Heart, NewsAction.Refresh -> Unit
        }
    }

    Box(Modifier.fillMaxSize().background(Boukin.colors.background).nestedScroll(bar.connection)) {
        GenrePage(genre, viewModel.shown, viewModel.cards.wished, viewModel.isLoading, viewModel.errorMessage) { action ->
            when (action) {
                is GenreAction.OpenBook -> open(LibraryDestination.BookPage(action.book))
                is GenreAction.Menu -> quick(action.book, action.action)
                GenreAction.OpenPile -> navigator.push { PileBooksScreen(ShelvesView(genre = genre)) }
                is GenreAction.OpenWinner -> navigator.push {
                    AwardWinnerScreen(action.winner, onTurnedDown = { viewModel.cards.setHidden(it, NewsCard.Award(action.winner)) })
                }
                is GenreAction.Popular -> handle(action.action)
                GenreAction.Refresh -> viewModel.load()
            }
        }
        ScrollAwayBar(genre.label, bar, showsAccount = false, onBack = { navigator.pop() })
    }
}

/** A popular book on the page Découvrir opens it on. */
@Composable
private fun PopularBookScreen(pick: Suggestion) {
    AuthorWorkScreen(
        pick.work,
        ReleaseItem.AcclaimedBook(requireNotNull(pick.chartKey), pick.format),
        pick.authors.firstOrNull().orEmpty(),
    )
}

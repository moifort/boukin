package com.polyforms.shiori.features.genre

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.shiori.features.authors.AuthorWork
import com.polyforms.shiori.features.authors.AuthorWorkScreen
import com.polyforms.shiori.features.discover.AwardWinnerScreen
import com.polyforms.shiori.features.discover.ReleaseItem
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.genre.components.pages.GenreAction
import com.polyforms.shiori.features.genre.components.pages.GenrePage
import com.polyforms.shiori.features.library.LibraryClient
import com.polyforms.shiori.features.library.LibraryDestination
import com.polyforms.shiori.features.library.LibraryDestinationScreen
import com.polyforms.shiori.features.library.PileBooksScreen
import com.polyforms.shiori.features.library.ShelvesView
import com.polyforms.shiori.features.library.rememberBookQuickActions
import com.polyforms.shiori.features.news.NewsCard
import com.polyforms.shiori.features.news.NewsClient
import com.polyforms.shiori.features.news.components.pages.NewsAction
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.ReloadsOnDataChange
import com.polyforms.shiori.shared.platform.ScrollAwayBar
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.platform.rememberScrollAwayState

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
            is NewsAction.OpenLibrary, is NewsAction.OpenPerson, is NewsAction.Heart, NewsAction.OpenAlerts, NewsAction.Refresh -> Unit
        }
    }

    Box(Modifier.fillMaxSize().background(Shiori.colors.background).nestedScroll(bar.connection)) {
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
    val release = pick.release
    val author = pick.authors.firstOrNull()
    AuthorWorkScreen(
        AuthorWork(pick.title, release.firstPublishedIn, pick.coverURL, release.language, release.series, author, pick.format),
        ReleaseItem.AcclaimedBook(requireNotNull(pick.chartKey), pick.format),
        author.orEmpty(),
    )
}

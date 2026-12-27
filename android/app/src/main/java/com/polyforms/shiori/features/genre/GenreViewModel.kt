package com.polyforms.shiori.features.genre

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.news.NewsCard
import com.polyforms.shiori.features.news.NewsClient
import com.polyforms.shiori.features.news.NewsViewModel
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.keeping
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

/** A genre's page: the reader's pile in it, its prizes and its popular books. */
class GenreViewModel(
    val genre: BookGenre,
    private val client: GenreClient,
    cards: NewsClient,
    scope: CoroutineScope,
) {
    /** What a popular book's buttons do, as on Découvrir's cards: this model is never loaded, it only acts. */
    val cards = NewsViewModel(cards, scope, caching = false)
    private var generation = 0

    var content by mutableStateOf(GenreContent())
        private set
    var isLoading by mutableStateOf(false)
        private set

    /** Said only over an empty page. */
    var errorMessage by mutableStateOf<String?>(null)
        private set

    /**
     * The content without the books turned down or taken: gone once their button has drained or
     * filled, back if the server refused.
     */
    val shown: GenreContent
        get() {
            val offers = content.offers ?: return content
            val gone = cards.dismissed
            if (gone.isEmpty()) return content
            return content.copy(
                offers = GenreOffers(
                    winners = offers.winners.filter { NewsCard.Award(it).key !in gone },
                    popular = offers.popular.filter { NewsCard.Discovery(it).key !in gone },
                ),
            )
        }

    /** Over books already on screen, what failed keeps what it last showed. */
    suspend fun load() {
        generation += 1
        val token = generation
        isLoading = true
        try {
            val (books, found) = coroutineScope {
                val pile = async { runCatching { client.pile(genre) } }
                val offers = async { runCatching { client.offers(genre) } }
                pile.await() to offers.await()
            }
            if (token != generation) return
            books.onSuccess { content = content.copy(pile = it) }
            found.onSuccess { content = content.copy(offers = it.copy(popular = keepingActedOn(it.popular))) }
            val message = listOfNotNull(books.exceptionOrNull(), found.exceptionOrNull())
                .filterNot(::isCancellation)
                .map(::reportError)
                .lastOrNull()
            errorMessage = if (content.isEmpty) message else null
        } finally {
            if (token == generation) isLoading = false
        }
    }

    /**
     * A book just added, wished for or turned down here keeps its place, its button saying so and
     * taking it back, though the server no longer offers it: the card leaves once its button has
     * filled or drained, not before, under the finger.
     */
    private fun keepingActedOn(fresh: List<Suggestion>): List<Suggestion> {
        val before = content.offers?.popular.orEmpty()
        val actedOn = before.filter(::isActedOn)
        return fresh.filter { book -> actedOn.none { it.id == book.id } }.keeping(actedOn, asIn = before) { it.id }
    }

    private fun isActedOn(book: Suggestion): Boolean {
        val card = NewsCard.Discovery(book)
        val wishes = cards.wished
        return wishes.isTurnedDown(card) || wishes.state(card, isWished = card.key in wishes) != null
    }
}

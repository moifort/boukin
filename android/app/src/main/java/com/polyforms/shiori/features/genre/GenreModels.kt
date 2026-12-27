package com.polyforms.shiori.features.genre

import com.polyforms.shiori.features.discover.AwardWinner
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.shared.Book

/** What a genre's page offers beyond the reader's own books. */
data class GenreOffers(
    /** The latest winners of the genre's awards, none for a genre without any. */
    val winners: List<AwardWinner> = emptyList(),
    /** What the genre's store chart acclaims, in the server's order. */
    val popular: List<Suggestion> = emptyList(),
)

/** Everything a genre's page draws. */
data class GenreContent(
    /** The reader's pile in the genre, the book added last first. */
    val pile: List<Book> = emptyList(),
    /** Null until the server answered: no chart is only said once known. */
    val offers: GenreOffers? = null,
) {
    val isEmpty: Boolean get() = pile.isEmpty() && offers?.winners.isNullOrEmpty() && offers?.popular.isNullOrEmpty()

    /** The cover whose colours run under the title: the first of the page. */
    val backdropURL: String?
        get() = pile.firstOrNull()?.coverURL ?: offers?.winners?.firstOrNull()?.coverURL ?: offers?.popular?.firstOrNull()?.coverURL
}

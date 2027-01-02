package com.polyforms.boukin.features.genre

import com.polyforms.boukin.features.library.shelfEntries
import com.polyforms.boukin.features.library.LibraryClient
import com.polyforms.boukin.features.library.ShelvesView
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookGenre

/**
 * What a genre's page asks of the server. The two are asked apart, so the pile still shows when the
 * charts do not answer.
 */
interface GenreClient {
    /** The books of the genre on the pile, the one added last first. */
    suspend fun pile(genre: BookGenre): List<Book>
    suspend fun offers(genre: BookGenre): GenreOffers

    companion object {
        val live: GenreClient = object : GenreClient {
            override suspend fun pile(genre: BookGenre) = LibraryClient.live.wholePile(ShelvesView(genre = genre)).shelfEntries.map { it.book }
            override suspend fun offers(genre: BookGenre) = GenreApi.offers(genre)
        }

        val preview: GenreClient = object : GenreClient {
            override suspend fun pile(genre: BookGenre) = GenreFixtures.content.pile
            override suspend fun offers(genre: BookGenre) = GenreFixtures.content.offers ?: GenreOffers()
        }
    }
}

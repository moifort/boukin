package com.polyforms.shiori.features.genre

import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.news.NewsFixtures
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.CommunityRating
import com.polyforms.shiori.shared.ReadingStatus
import java.time.Instant
import java.time.temporal.ChronoUnit

object GenreFixtures {
    private fun waiting(id: String, title: String, author: String, genre: BookGenre, days: Long) = Book(
        id = id,
        title = title,
        authors = listOf(author),
        genre = genre,
        status = ReadingStatus.TO_READ,
        shelvedAt = Instant.now().minus(days, ChronoUnit.DAYS),
    )

    private fun acclaimed(id: String, title: String, author: String, isbn: String, average: Double, count: Int) = Suggestion(
        id = "popular-$id",
        format = ReleaseFormat.BOOK,
        title = title,
        originalTitle = title,
        originalLanguage = BookLanguage.EN,
        authors = listOf(author),
        reason = "",
        short = "",
        references = emptyList(),
        state = AwaitedState.AVAILABLE,
        watched = false,
        date = null,
        coverURL = "https://covers.openlibrary.org/b/isbn/$isbn-L.jpg",
        storeURL = null,
        awaitableFormats = emptyList(),
        awaitedEditionId = null,
    ).copy(chartKey = id, chartRating = CommunityRating(average, count))

    val popular = listOf(
        acclaimed("dune", "Dune", "Frank Herbert", "9780441013593", 4.7, 12_840),
        acclaimed("three-body", "Le Problème à trois corps", "Liu Cixin", "9780765382030", 4.4, 8_120),
        acclaimed("hail-mary", "Projet Dernière Chance", "Andy Weir", "9780593135204", 4.8, 21_300),
    )

    /** A genre with everything: books on the pile, prizes, a chart. */
    val content = GenreContent(
        pile = listOf(
            waiting("hyperion", "Hypérion", "Dan Simmons", BookGenre.SCIENCE_FICTION, 1),
            waiting("ubik", "Ubik", "Philip K. Dick", BookGenre.SCIENCE_FICTION, 3),
        ),
        offers = GenreOffers(winners = NewsFixtures.awards.first().winners, popular = popular),
    )

    /** A genre no store chart answers for. */
    val pileOnly = GenreContent(
        pile = listOf(waiting("fleurs-du-mal", "Les Fleurs du mal", "Charles Baudelaire", BookGenre.POETRY, 1)),
        offers = GenreOffers(),
    )
}

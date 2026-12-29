package com.polyforms.shiori.features.library

import com.polyforms.shiori.features.discover.AwaitedEditionScreen
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.wishlist.WishScreen
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.series.SeriesOpening
import androidx.compose.runtime.Composable
import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.authors.AuthorScreen
import com.polyforms.shiori.features.authors.AuthorShelfScreen
import com.polyforms.shiori.features.book.BookScreen
import com.polyforms.shiori.features.influencers.InfluencerDestination
import com.polyforms.shiori.features.influencers.InfluencerScreen
import com.polyforms.shiori.features.influencers.InfluencerShelfScreen
import com.polyforms.shiori.features.narrators.NarratorDestination
import com.polyforms.shiori.features.narrators.NarratorScreen
import com.polyforms.shiori.features.narrators.NarratorShelfScreen
import com.polyforms.shiori.features.series.SeriesScreen
import com.polyforms.shiori.features.series.SeriesShelfFilter
import com.polyforms.shiori.features.series.SeriesShelfScreen
import com.polyforms.shiori.features.series.SetAsideSeriesScreen
import com.polyforms.shiori.features.wishlist.WishlistScreen
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.ReadingStatus

/** Every page the Library opens. */
sealed interface LibraryDestination {
    data class BookPage(val book: Book) : LibraryDestination
    /** The formats and genres are the opener's, offered again over the shelf: the genres as its pills, the genre tiles opening it on theirs. */
    data class Shelf(
        val shelf: BookShelf,
        val view: ShelvesView = ShelvesView(),
        val status: ReadingStatus? = null,
        val formats: List<BookFormat> = emptyList(),
        val genres: List<BookGenre> = emptyList(),
    ) : LibraryDestination
    data class SeriesShelf(val filter: SeriesShelfFilter = SeriesShelfFilter.ALL) : LibraryDestination
    data object SetAsideSeries : LibraryDestination
    /** A saga, and what its opener knew of it: drawn while its first answer comes. */
    data class Series(val id: String, val opening: SeriesOpening? = null) : LibraryDestination
    /** The authors, in the order asked: Découvrir opens them on "Préférés". */
    data class Authors(val order: AuthorListOrder = AuthorListOrder.RECENT) : LibraryDestination
    data class Author(val author: AuthorDestination) : LibraryDestination
    data class Narrators(val order: AuthorListOrder = AuthorListOrder.RECENT) : LibraryDestination
    data class Narrator(val narrator: NarratorDestination) : LibraryDestination
    data object Influencers : LibraryDestination
    data class Influencer(val influencer: InfluencerDestination) : LibraryDestination
    data object Wishlist : LibraryDestination
    data class WishPage(val wish: Wish) : LibraryDestination
    data class EditionPage(val edition: AwaitedEdition) : LibraryDestination

    companion object {
        fun of(request: LibraryRequest): LibraryDestination? = request.opens ?: if (request.opensWishlist) Wishlist else when (val filter = request.filter) {
            is LibraryFilter.Status -> when (filter.status) {
                ReadingStatus.TO_READ -> Shelf(BookShelf.TO_READ)
                ReadingStatus.READ -> Shelf(BookShelf.READ)
                ReadingStatus.READING -> Shelf(BookShelf.ALL, status = ReadingStatus.READING)
                ReadingStatus.DROPPED -> Shelf(BookShelf.DROPPED)
            }
            LibraryFilter.Favorites -> Shelf(BookShelf.LOVED)
            null -> null
        }
    }
}

@Composable
fun LibraryDestinationScreen(destination: LibraryDestination, client: LibraryClient = LibraryClient.live) {
    when (destination) {
        is LibraryDestination.BookPage -> BookScreen(destination.book.id, seed = destination.book)
        // The pile has its own page; every other shelf of the reader's books opens "Livres", narrowed.
        is LibraryDestination.Shelf -> if (destination.shelf == BookShelf.TO_READ && destination.status == null) {
            PileScreen(destination.view, client)
        } else {
            BookShelfScreen(destination.shelf, destination.view, destination.status, destination.formats, destination.genres, client)
        }
        is LibraryDestination.SeriesShelf -> SeriesShelfScreen(destination.filter)
        LibraryDestination.SetAsideSeries -> SetAsideSeriesScreen()
        is LibraryDestination.Series -> SeriesScreen(destination.id, opening = destination.opening)
        is LibraryDestination.Authors -> AuthorShelfScreen(destination.order)
        is LibraryDestination.Author -> AuthorScreen(destination.author.key, destination.author.name)
        is LibraryDestination.Narrators -> NarratorShelfScreen(destination.order, library = client)
        is LibraryDestination.Narrator -> NarratorScreen(destination.narrator.key, destination.narrator.name)
        LibraryDestination.Influencers -> InfluencerShelfScreen(library = client)
        is LibraryDestination.Influencer -> InfluencerScreen(destination.influencer.name, library = client)
        LibraryDestination.Wishlist -> WishlistScreen()
        is LibraryDestination.WishPage -> WishScreen(destination.wish)
        is LibraryDestination.EditionPage -> AwaitedEditionScreen(destination.edition)
    }
}

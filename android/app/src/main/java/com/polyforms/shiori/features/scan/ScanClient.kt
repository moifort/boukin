package com.polyforms.shiori.features.scan

import com.polyforms.shiori.features.book.CommunityRatingSources
import com.polyforms.shiori.shared.CommunityRating
import com.polyforms.shiori.shared.BookRecommendation
import com.polyforms.shiori.features.book.BookApi
import com.polyforms.shiori.features.book.BookCorrection
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.book.BookVocabulary
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.wishlist.WishlistApi
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.SeriesStripItem

/** What a scan asks of the server: reading a cover, a link or a title, and adding the book. */
interface ScanClient {
    suspend fun scan(jpeg: ByteArray): ScannedBook
    suspend fun lookUpLink(link: String): ScannedBook
    suspend fun lookUpTitle(title: String): ScannedBook
    suspend fun searchTitle(title: String): List<TitleCandidate>
    suspend fun add(draft: BookDraft): Book
    suspend fun update(id: String, correction: BookCorrection): Book
    suspend fun rate(id: String, stars: Double): Book
    suspend fun setFavorite(id: String, favorite: Boolean): Book

    /** Records who recommended a book just added. */
    suspend fun recommend(id: String, recommendation: BookRecommendation): Book
    suspend fun awaitableFormats(language: BookLanguage, format: BookFormat): List<ReleaseFormat>

    /** The formats a book not added yet may be wished for in: the book, and its recording once the release watch found it. */
    suspend fun wishableFormats(title: String, author: String, language: BookLanguage, format: BookFormat): List<ReleaseFormat> = listOf(ReleaseFormat.BOOK)

    /** What the reader keeps already of the book: their copy, their wish, the editions they await. */
    suspend fun holdings(title: String, author: String, isbn13: String?): DraftHoldings = DraftHoldings()

    /** What Amazon's or Audible's readers think of it, asked apart: the scan never waits on it. */
    suspend fun publicRating(book: Book): CommunityRating? = null
    suspend fun vocabulary(): BookVocabulary
    suspend fun subgenres(): List<String>
    suspend fun detectShelf(jpeg: ByteArray): List<DetectedBook>
    suspend fun shelfCovers(books: List<DetectedBook>): List<String?>
    suspend fun addDetected(books: List<DetectedBook>): List<Book>
    suspend fun wish(draft: BookDraft): Wish
    /** The volumes of the scanned book's saga, held or lacking, for the row the review draws as a book's page does. */
    suspend fun sagaVolumes(seriesId: String, language: BookLanguage?): List<SeriesStripItem> = emptyList()
    /** The same row with the saga's catalogue built when nobody had: one grounded model call, paid once for every reader. */
    suspend fun cataloguedSagaVolumes(seriesId: String, language: BookLanguage?, proposal: com.polyforms.shiori.features.series.SeriesProposal?): List<SeriesStripItem> = emptyList()

    companion object {
        val live: ScanClient = object : ScanClient {
            override suspend fun scan(jpeg: ByteArray) = ScanApi.scan(jpeg)
            override suspend fun lookUpLink(link: String) = ScanApi.lookUpLink(link)
            override suspend fun lookUpTitle(title: String) = ScanApi.lookUpTitle(title)
            override suspend fun searchTitle(title: String) = ScanApi.searchTitle(title)
            override suspend fun add(draft: BookDraft) = BookApi.add(draft)
            override suspend fun update(id: String, correction: BookCorrection) = BookApi.update(id, correction)
            override suspend fun rate(id: String, stars: Double) = BookApi.rate(id, stars)
            override suspend fun setFavorite(id: String, favorite: Boolean) = BookApi.setFavorite(id, favorite)
            override suspend fun recommend(id: String, recommendation: BookRecommendation) = BookApi.setRecommendation(id, recommendation)
            override suspend fun awaitableFormats(language: BookLanguage, format: BookFormat) = AwaitedApi.formats(language, format)
            override suspend fun wishableFormats(title: String, author: String, language: BookLanguage, format: BookFormat) =
                AwaitedApi.wishableFormats(title, author, language, format)
            override suspend fun holdings(title: String, author: String, isbn13: String?) = ScanApi.holdings(title, author, isbn13)
            override suspend fun publicRating(book: Book) = CommunityRatingSources.named(book)
            override suspend fun vocabulary() = BookApi.vocabulary()
            override suspend fun subgenres() = BookApi.subgenres()
            override suspend fun detectShelf(jpeg: ByteArray) = ScanApi.detect(jpeg)
            override suspend fun shelfCovers(books: List<DetectedBook>) = ScanApi.shelfCovers(books)
            override suspend fun addDetected(books: List<DetectedBook>) = ScanApi.addDetected(books)
            // Who posted a shared screenshot is kept as the wish's source.
            override suspend fun wish(draft: BookDraft) = WishlistApi.wish(draft, Wish.Origin.SCAN, draft.recommendation?.recommenderName, draft.sharedOn)
            override suspend fun sagaVolumes(seriesId: String, language: BookLanguage?) = BookApi.sagaVolumes(seriesId, language)
            override suspend fun cataloguedSagaVolumes(seriesId: String, language: BookLanguage?, proposal: com.polyforms.shiori.features.series.SeriesProposal?) =
                BookApi.cataloguedSagaVolumes(seriesId, language, proposal)
        }
    }
}

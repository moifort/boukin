package com.polyforms.boukin.features.scan

import kotlinx.coroutines.cancelAndJoin
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.CommunityRating
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.features.series.SeriesProposal
import com.polyforms.boukin.features.wishlist.WishlistFixtures
import com.polyforms.boukin.features.wishlist.WishlistEntry
import com.polyforms.boukin.shared.components.organisms.HiddenTick
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.components.organisms.AddMenuRow
import com.polyforms.boukin.shared.components.organisms.AddMenuSection
import com.polyforms.boukin.shared.components.organisms.addMenuEntries
import com.polyforms.boukin.shared.platform.MenuEntry
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.UnknownHostException

class ScanWantedTest {
    private val draft = BookDraft("Title", listOf("Author", "Other"))
    private val audio = ReleaseFormat.AUDIOBOOK

    private val wished = DraftHoldings(wanted = listOf(WishlistEntry.OfWish(WishlistFixtures.wishes[0])))

    @Test
    fun theHoldingsAreAskedForTheCorrectedBookAndIncompleteDraftsAskNothing() = runBlocking {
        val calls = mutableListOf<String>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun holdings(title: String, author: String, isbn13: String?): DraftHoldings {
                calls.add("$title, $author")
                return if (title == "Title") wished else DraftHoldings()
            }
        })
        model.review(draft, emptyList())
        model.loadHoldings(draft)
        assertEquals(wished.wanted, model.wanted)
        for (incomplete in listOf(draft.copy(title = ""), draft.copy(authors = emptyList()))) model.loadHoldings(incomplete)
        assertEquals(wished.wanted, model.wanted)
        model.loadHoldings(draft.copy(title = "Next"))
        assertTrue(model.wanted.isEmpty())
        assertEquals(listOf("Title, Author", "Next, Author"), calls)
    }

    @Test
    fun aLookupThatFailsKeepsWhatWasKnownAndTheOffers() = runBlocking {
        var answers = true
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun holdings(title: String, author: String, isbn13: String?): DraftHoldings = if (answers) wished else throw UnknownHostException()
            override suspend fun awaitableFormats(language: BookLanguage, format: BookFormat) = listOf(audio)
            override suspend fun wishableFormats(title: String, author: String, language: BookLanguage, format: BookFormat) =
                listOf(ReleaseFormat.BOOK)
            override suspend fun wish(draft: BookDraft) = WishlistFixtures.wishes[0]
        })
        model.review(draft, emptyList())
        model.loadHoldings(draft)
        answers = false
        model.loadHoldings(draft)
        model.loadAwaitable(BookLanguage.FR, draft.format)
        assertEquals(wished.wanted, model.wanted)
        assertNull(model.error)
        assertEquals(listOf(audio), model.awaitable)
        assertEquals(listOf(ReleaseFormat.BOOK), model.wishable)
        assertEquals(WishlistFixtures.wishes[0], model.wish(draft))
    }

    @Test
    fun aLateAnswerCannotMarkTheNextBook() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val answer = CompletableDeferred<DraftHoldings>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun holdings(title: String, author: String, isbn13: String?): DraftHoldings {
                started.complete(Unit)
                return answer.await()
            }
        })
        model.review(draft, emptyList())
        val request = launch { model.loadHoldings(draft) }
        started.await()
        model.retake()
        model.review(draft.copy(title = "Next"), emptyList())
        answer.complete(wished)
        request.join()
        assertTrue(model.wanted.isEmpty())
    }

    @Test
    fun theSameEditionTakenUpAgainAsksTheCatalogueOnceAndAnotherLanguageAsksAgain() = runBlocking {
        val asked = mutableListOf<BookLanguage?>()
        val model = ScanViewModel(quiet { asked.add(it) }, scope = this)
        model.review(ScanFixtures.sagaDraft, emptyList())
        model.loadReview(BookLanguage.FR, BookFormat.BOOK)
        model.loadReview(BookLanguage.FR, BookFormat.BOOK)
        assertEquals(listOf<BookLanguage?>(BookLanguage.FR), asked)
        model.loadReview(BookLanguage.EN, BookFormat.BOOK)
        assertEquals(listOf<BookLanguage?>(BookLanguage.FR, BookLanguage.EN), asked)
    }

    // The page gone while the catalogue was built paid for it twice.
    @Test
    fun aReviewPutAwayWhileItsCatalogueIsBuiltPaysOnce() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val gate = CompletableDeferred<Unit>()
        var asked = 0
        val model = ScanViewModel(
            quiet {
                asked += 1
                started.complete(Unit)
                gate.await()
            },
            scope = this,
        )
        model.review(ScanFixtures.sagaDraft, emptyList())
        val page = launch { model.loadReview(BookLanguage.FR, BookFormat.BOOK) }
        started.await()
        page.cancelAndJoin()
        gate.complete(Unit)
        model.loadReview(BookLanguage.FR, BookFormat.BOOK)
        assertEquals(1, asked)
        assertEquals(ScanFixtures.sagaVolumes, model.sagaVolumes)
    }

    /** Answers everything a review loads without the network, telling each catalogue asked. */
    private fun quiet(onCatalogue: suspend (BookLanguage?) -> Unit) = object : ScanClient by ScanClient.live {
        override suspend fun awaitableFormats(language: BookLanguage, format: BookFormat) = emptyList<ReleaseFormat>()
        override suspend fun wishableFormats(title: String, author: String, language: BookLanguage, format: BookFormat) = listOf(ReleaseFormat.BOOK)
        override suspend fun publicRating(book: Book): CommunityRating? = null
        override suspend fun sagaVolumes(seriesId: String, language: BookLanguage?) = emptyList<SeriesStripItem>()
        override suspend fun cataloguedSagaVolumes(seriesId: String, language: BookLanguage?, proposal: SeriesProposal?): List<SeriesStripItem> {
            onCatalogue(language)
            return ScanFixtures.sagaVolumes
        }
    }

    @Test
    fun previousWishesStayActionableByFormatButLocalWishesStayDisabled() {
        val sections = AddMenuSection.of(emptyList(), listOf(ReleaseFormat.BOOK), listOf(audio))
        val choices = mutableListOf<AddMenuRow>()
        val items = addMenuEntries(sections, HiddenTick(false) {}, wanted = ReleaseFormat.entries.toSet()) { row, _ ->
            choices.add(row)
        }.filterIsInstance<MenuEntry.Item>()
        assertEquals(2, items.size)
        items.forEach {
            assertTrue(it.enabled)
            assertEquals("bookmark.fill", it.symbol)
            assertTrue(!it.subtitle.isNullOrBlank())
            it.action()
        }
        assertEquals(listOf(AddMenuRow.WISH, AddMenuRow.AWAIT), choices)
        val local = addMenuEntries(sections, HiddenTick(false) {}, wished = setOf(ReleaseFormat.BOOK), wanted = setOf(ReleaseFormat.BOOK)) { _, _ -> }
            .filterIsInstance<MenuEntry.Item>()
        assertFalse(local.first().enabled)
        assertNull(local.first().subtitle)
        assertNull(local.last().subtitle)
    }
}

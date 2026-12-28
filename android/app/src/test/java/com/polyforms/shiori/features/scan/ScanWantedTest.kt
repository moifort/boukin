package com.polyforms.shiori.features.scan

import com.polyforms.shiori.shared.components.organisms.HiddenTick
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.components.organisms.AddMenuRow
import com.polyforms.shiori.shared.components.organisms.AddMenuSection
import com.polyforms.shiori.shared.components.organisms.addMenuEntries
import com.polyforms.shiori.shared.platform.MenuEntry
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

    @Test
    fun identifiesTheBookWithoutALanguageAndIgnoresIncompleteDrafts() = runBlocking {
        val calls = mutableListOf<Pair<String, String>>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun wantedFormats(title: String, author: String): List<ReleaseFormat> {
                calls.add(title to author)
                return listOf(audio)
            }
        })
        model.review(draft, emptyList())
        model.loadAwaitable(null, draft.format)
        assertEquals(listOf(audio), model.wanted)
        for (incomplete in listOf(draft.copy(title = ""), draft.copy(authors = emptyList()))) {
            model.review(incomplete, emptyList())
            model.loadAwaitable(null, draft.format)
            assertTrue(model.wanted.isEmpty())
        }
        assertEquals(listOf("Title" to "Author"), calls)
    }

    @Test
    fun lookupFailureLeavesBothOffersAndTheWishAvailable() = runBlocking {
        var saved: BookDraft? = null
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun wantedFormats(title: String, author: String): List<ReleaseFormat> = throw UnknownHostException()
            override suspend fun awaitableFormats(language: BookLanguage, format: BookFormat) = listOf(audio)
            override suspend fun wishableFormats(title: String, author: String, language: BookLanguage, format: BookFormat) =
                listOf(ReleaseFormat.BOOK)
            override suspend fun wish(draft: BookDraft) { saved = draft }
        })
        model.review(draft, emptyList())
        model.loadAwaitable(BookLanguage.FR, draft.format)
        assertTrue(model.wanted.isEmpty())
        assertNull(model.error)
        assertEquals(listOf(audio), model.awaitable)
        assertEquals(listOf(ReleaseFormat.BOOK), model.wishable)
        assertTrue(model.wish(draft))
        assertEquals(draft, saved)
    }

    @Test
    fun lateAnswerCannotMarkTheNextVolume() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val answer = CompletableDeferred<List<ReleaseFormat>>()
        val model = ScanViewModel(object : ScanClient by ScanClient.live {
            override suspend fun wantedFormats(title: String, author: String): List<ReleaseFormat> {
                started.complete(Unit)
                return answer.await()
            }
        })
        model.review(draft, emptyList())
        val request = launch { model.loadAwaitable(null, draft.format) }
        started.await()
        model.retake()
        model.review(draft.copy(title = "Next"), emptyList())
        answer.complete(listOf(audio))
        request.join()
        assertTrue(model.wanted.isEmpty())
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

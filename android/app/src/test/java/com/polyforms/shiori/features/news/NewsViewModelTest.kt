package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.CursorPage
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class NewsViewModelTest {
    private fun client(
        onWishReleased: suspend (BookDraft) -> String = { "wish-1" },
        onAddFriendBook: suspend (String, String, CopiedStatus, BookFormat) -> String = { _, _, _, _ -> "book-1" },
        onDeleteBook: suspend (String) -> Unit = {},
    ): NewsClient = object : NewsClient {
        override suspend fun feed(after: String?, limit: Int) = CursorPage(emptyList<FeedEvent>(), false, null)
        override suspend fun upcoming() = emptyList<UpcomingRelease>()
        override suspend fun yearReleases() = emptyList<UpcomingRelease>()
        override suspend fun narratorNews() = emptyList<NarratorNews>()
        override suspend fun addFriendBook(friendId: String, bookId: String, status: CopiedStatus, format: BookFormat, hidden: Boolean) =
            onAddFriendBook(friendId, bookId, status, format)
        override suspend fun wishFriendBook(friendId: String, bookId: String, format: ReleaseFormat) = "wish-friend"
        override suspend fun awaitFriendBook(friendId: String, bookId: String, format: ReleaseFormat) = "edition-friend"
        override suspend fun addReleased(draft: BookDraft) = "book-released"
        override suspend fun wishReleased(draft: BookDraft) = onWishReleased(draft)
        override suspend fun awaitReleased(draft: BookDraft, format: ReleaseFormat, origin: Wish.Origin) = "edition-released"
        override suspend fun deleteBook(id: String) = onDeleteBook(id)
    }

    @Test
    fun wishingAnUpcomingReleaseHonoursTheChosenFormat() = runBlocking {
        val wishedFormats = mutableListOf<BookFormat>()
        val viewModel = NewsViewModel(
            client = client(onWishReleased = { draft ->
                wishedFormats += draft.format
                "wish-audio"
            }),
            scope = this,
            caching = false,
        )
        val release = UpcomingRelease(
            id = "saga~red-rising~6",
            source = ReleaseSource.SAGA,
            format = BookFormat.BOOK,
            title = "Light Bringer",
            authors = listOf("Pierce Brown"),
            date = "2027-02-01",
            coverURL = null,
            seriesName = "Red Rising",
            volume = 6,
            author = null,
            sagaRating = null,
            sagaFavorite = false,
        )
        val card = NewsCard.Upcoming(release)

        viewModel.wish(card, ReleaseFormat.AUDIOBOOK)

        assertEquals(listOf(BookFormat.AUDIOBOOK), wishedFormats)
        assertTrue(card.key in viewModel.wished)
    }

    @Test
    fun theReadersVoteIsReadWithTheOpeningOrAlone() = runBlocking {
        val base = client()
        val alone = object : NewsClient by base {
            override suspend fun readersChoice() = NewsFixtures.readersChoice
        }
        val opened = object : NewsClient by base {
            override val opening: (suspend (Int) -> NewsOpening) = {
                NewsOpening(CursorPage(emptyList(), false, null), emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), readersChoice = NewsFixtures.readersChoice)
            }
        }
        for (client in listOf(alone, opened)) {
            val viewModel = NewsViewModel(client = client, scope = this, caching = false)
            viewModel.load()
            assertEquals(NewsFixtures.readersChoice, viewModel.readersChoice)
        }
    }

    @Test
    fun undoingAFriendBookAddClearsTakenState() = runBlocking {
        val deleted = mutableListOf<String>()
        val viewModel = NewsViewModel(
            client = client(
                onAddFriendBook = { _, _, _, _ -> "book-friend-1" },
                onDeleteBook = { deleted += it },
            ),
            scope = this,
            caching = false,
        )
        val event = FeedEvent(
            id = "marc~loved~dune",
            kind = FeedEventKind.LOVED,
            at = Instant.ofEpochSecond(1_794_312_000),
            friendId = "marc",
            friendName = "Marc",
            avatarHero = null,
            avatarColor = null,
            bookId = "book-marc-1",
            title = "Dune",
            authors = listOf("Frank Herbert"),
            format = BookFormat.BOOK,
            coverURL = null,
            rating = 5.0,
            alsoStartedBy = 0,
            inLibrary = false,
        )
        val card = NewsCard.Friend(FriendMove(event, emptyList()))

        viewModel.add(card, CopiedStatus.TO_READ, BookFormat.BOOK)
        assertTrue(event.bookId in viewModel.taken)

        viewModel.undo(card, isWished = false)

        assertEquals(listOf("book-friend-1"), deleted)
        assertFalse(event.bookId in viewModel.taken)
        assertNull(viewModel.wished.state(card, isWished = false))
    }
}

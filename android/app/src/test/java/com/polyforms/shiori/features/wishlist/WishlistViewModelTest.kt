package com.polyforms.shiori.features.wishlist

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.shared.BookRecommendation
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class WishlistViewModelTest {
    /**
     * An edition awaited from a scan: the page opens and asks for the list while the edition is
     * being added, then asks again once it is.
     */
    @Test
    fun `the list asked for first never replaces the one asked for after`() = runBlocking {
        val asked = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val client = object : WishlistClient {
            var isLater = false
            override suspend fun wishlist(): Wishlist {
                if (isLater) return WishlistFixtures.wishlist
                isLater = true
                asked.complete(Unit)
                release.await()
                return Wishlist()
            }
            override suspend fun remove(wishId: String) = Unit
            override suspend fun addBook(draft: BookDraft) = Unit
            override suspend fun stopAwaiting(editionId: String) = Unit
            override suspend fun setRecommendation(wishId: String, recommendation: BookRecommendation?) = error("not asked")
        }
        val viewModel = WishlistViewModel(client, CoroutineScope(Dispatchers.Unconfined), caching = false)

        val first = launch { viewModel.loadOnAppear() }
        asked.await()
        viewModel.load()
        release.complete(Unit)
        first.join()

        assertEquals(WishlistFixtures.wishlist, viewModel.wishlist)
        assertFalse(viewModel.isLoading)
    }
}

package com.polyforms.shiori.features.friends

import androidx.compose.runtime.mutableIntStateOf
import com.polyforms.shiori.shared.platform.ReloadsOnWideChange
import com.polyforms.shiori.shared.pills
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.WishlistSource
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.features.wishlist.components.pages.WishlistBooksAction
import com.polyforms.shiori.features.wishlist.components.pages.WishlistBooksFilterMenu
import com.polyforms.shiori.features.wishlist.components.pages.WishlistBooksPage
import com.polyforms.shiori.features.wishlist.months
import com.polyforms.shiori.features.wishlist.narrowed
import com.polyforms.shiori.features.wishlist.sources
import com.polyforms.shiori.shared.BookGenre
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.ScrollAwayBar
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.platform.rememberScrollAwayState
import com.polyforms.shiori.shared.reportError
import kotlinx.serialization.builtins.ListSerializer

/**
 * A friend's "Liste d'envies", connected: the reader's own wishlist "Livres" — the covers under the
 * month each was wished in, the genre pills, the menu of where they came from — over the friend's
 * wishes, read only: no "Retirer", no "Partager". Where a wish came from is said by kind alone, never
 * the friend or the award it was seen at. A cover opens the book's page, from which the reader takes
 * it for themselves.
 *
 * It opens on the wishes it last showed for the friend, refreshed silently; a first opening shows a
 * spinner, never the empty list it has not read yet.
 */
@Composable
fun FriendWishlistScreen(
    friendId: String,
    friendName: String,
    /** The face the friend wears in the bar of a wish's page. */
    friendAvatar: AccountAvatar,
    client: FriendsClient = FriendsClient.live,
    /** Whether the wishes last shown are kept on disk; off in previews. */
    caching: Boolean = true,
) {
    val navigator = currentNavigator
    val bar = rememberScrollAwayState()
    // The friend's wishes as last shown, one file per friend.
    val cache = remember(friendId) { if (caching) SnapshotCache("friend-wishes-$friendId", 1, ListSerializer(Wish.serializer())) else null }
    var wishlist by remember(friendId) { mutableStateOf(cache?.read()?.let { Wishlist(wishes = it) }) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var genre by remember { mutableStateOf<BookGenre?>(null) }
    var source by remember { mutableStateOf<WishlistSource?>(null) }
    // Marks the latest load: an earlier one never lands over it.
    var generation by remember(friendId) { mutableIntStateOf(0) }
    suspend fun load() {
        generation += 1
        val requested = generation
        try {
            val wishes = client.wishes(friendId)
            if (requested != generation) return
            wishlist = Wishlist(wishes = wishes)
            errorMessage = null
            cache?.write(wishes)
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            if (requested == generation) errorMessage = reportError(error)
        }
    }
    LaunchedEffect(friendId) { load() }
    // A cover picked on a page opened from here is drawn on the way back.
    ReloadsOnWideChange { load() }
    val base = wishlist ?: Wishlist()
    val filtered = base.narrowed(source)
    val genres = filtered.genres
    Box(Modifier.fillMaxSize().background(Shiori.colors.groupedBackground).nestedScroll(bar.connection)) {
        WishlistBooksPage(
            filtered.narrowed(null, genre).months(),
            genres.pills(genre),
            genre,
            dropsWishes = false,
            // Said once the list is read: while it loads, the spinner.
            emptyMessage = if (wishlist?.isEmpty == true) L("%@ n'a encore aucune envie.", friendName) else null,
            isLoading = wishlist == null && errorMessage == null,
            errorMessage = if (wishlist == null) errorMessage else null,
        ) { action ->
            when (action) {
                is WishlistBooksAction.SelectGenre -> genre = action.genre
                is WishlistBooksAction.SelectSource -> {
                    source = action.source
                    genre = null
                }
                WishlistBooksAction.Refresh -> load()
                is WishlistBooksAction.Open -> (action.entry as? WishlistEntry.OfWish)?.let { entry ->
                    navigator.push { FriendWishScreen(entry.wish, friendId, friendName, friendAvatar) }
                }
                // A friend's list holds no edition awaited, and is never the reader's to drop.
                is WishlistBooksAction.Drop, is WishlistBooksAction.SelectAvailability, is WishlistBooksAction.SelectOrder, is WishlistBooksAction.OpenAccount -> Unit
            }
        }
        ScrollAwayBar(
            L("Livres"),
            bar,
            showsAccount = false,
            onBack = { navigator.pop() },
            // The list it belongs to under the title, as the reader's own says it.
            subtitle = L("Liste d'envies"),
            pinned = {
                WishlistBooksFilterMenu(base.sources, source) { action ->
                    if (action is WishlistBooksAction.SelectSource) {
                        source = action.source
                        genre = null
                    }
                }
            },
        )
    }
}

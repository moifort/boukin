package com.polyforms.shiori.features.friends

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.polyforms.shiori.features.friends.components.pages.FriendAction
import com.polyforms.shiori.features.friends.components.pages.FriendDetailPage
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.ScreenBar
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

/**
 * A friend's page, connected: finds them among the friends, loads their statistics and the people
 * they share with, pushes their books, series, pile and wishlist, a cover of their years, a friend
 * they share with the reader. Opened from their row or their avatar's menu in the Amis tab, or from
 * the avatar and name in a friend's book or wish page.
 */
@Composable
fun FriendScreen(friendId: String, name: String, avatar: AccountAvatar, client: FriendsClient = FriendsClient.live) {
    val navigator = currentNavigator
    var friend by remember { mutableStateOf<Friend?>(null) }
    var statistics by remember { mutableStateOf<FriendStatistics?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var invitationError by remember { mutableStateOf<String?>(null) }
    var friendsOfFriend by remember { mutableStateOf<List<FriendOfFriend>>(emptyList()) }

    suspend fun load() = coroutineScope {
        // Apart from the page: a failure leaves the rail out, nothing else.
        launch {
            try {
                friendsOfFriend = client.friendsOf(friendId)
            } catch (failure: Exception) {
                if (isCancellation(failure)) throw failure
                reportError(failure)
            }
        }
        try {
            val friends = async { client.friends() }
            val fetched = async { client.statistics(friendId) }
            friend = friends.await().firstOrNull { it.userId == friendId }
            statistics = fetched.await()
            errorMessage = if (friend == null) L("Ce lecteur ne partage plus sa bibliothèque avec vous.") else null
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            errorMessage = reportError(error)
        }
        isLoading = false
    }
    LaunchedEffect(friendId) { load() }

    Box(Modifier.fillMaxSize()) {
        FriendDetailPage(
            name = friend?.displayName ?: name,
            avatar = friend?.avatar ?: avatar,
            friend = friend,
            backdropURL = statistics?.years?.flatMap { it.books }?.firstNotNullOfOrNull { it.coverURL },
            statistics = statistics,
            isLoading = isLoading,
            errorMessage = errorMessage,
            friendsOfFriend = friendsOfFriend,
        ) { action ->
            val shown = friend
            when (action) {
                is FriendAction.OpenBook -> navigator.push { FriendBookScreen(friendId, action.book.id, shown?.displayName ?: name, seed = action.book) }
                FriendAction.Refresh -> load()
                is FriendAction.Invite -> {
                    val person = friendsOfFriend.firstOrNull { it.id == action.person.id && it.canInvite }
                    if (person != null) {
                        fun update(next: FriendOfFriend) {
                            friendsOfFriend = friendsOfFriend.map { if (it.id == next.id) next else it }
                        }
                        update(person.copy(sending = true))
                        try {
                            client.inviteFriendOfFriend(friendId, requireNotNull(person.userId))
                            update(person.copy(invited = true))
                        } catch (failure: Exception) {
                            update(person)
                            if (isCancellation(failure)) throw failure
                            invitationError = reportError(failure)
                        }
                    }
                }
                is FriendAction.OpenFriend -> action.person.takeIf { it.mutual }?.userId?.let { userId ->
                    navigator.push { FriendScreen(userId, action.person.displayName, action.person.avatar, client) }
                }
                FriendAction.OpenLoved -> shown?.let { navigator.push { FriendLibraryScreen(it.userId, it.displayName, FriendShelfFilter.Loved) } }
                FriendAction.OpenLibrary -> shown?.let { navigator.push { FriendLibraryScreen(it.userId, it.displayName) } }
                FriendAction.OpenSeries -> shown?.let { navigator.push { FriendSeriesListScreen(it.userId, it.displayName) } }
                FriendAction.OpenPile -> shown?.let {
                    navigator.push { FriendLibraryScreen(it.userId, it.displayName, FriendShelfFilter.Status(ReadingStatus.TO_READ), opensPile = true) }
                }
                FriendAction.OpenWishlist -> shown?.let { navigator.push { FriendWishlistScreen(it.userId, it.displayName, it.avatar) } }
            }
        }
        // The hero names them: the bar holds Back alone.
        ScreenBar(title = "")
        invitationError?.let { message ->
            androidx.compose.material3.AlertDialog(
                onDismissRequest = { invitationError = null },
                text = { androidx.compose.material3.Text(message) },
                confirmButton = {
                    androidx.compose.material3.TextButton({ invitationError = null }) { androidx.compose.material3.Text(L("OK")) }
                },
            )
        }
    }
}

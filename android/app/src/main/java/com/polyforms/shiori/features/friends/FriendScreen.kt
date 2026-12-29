package com.polyforms.shiori.features.friends

import com.polyforms.shiori.shared.platform.ReloadsOnWideChange
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.polyforms.shiori.features.friends.components.pages.FriendAction
import com.polyforms.shiori.features.friends.components.pages.FriendDetailPage
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.components.styles.SuccessTap
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.platform.ScreenBar
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.async
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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
    val cache = remember(friendId) { friendPageCache(friendId) }
    val initial = remember(friendId) {
        FriendPageSnapshot.initial(friendId, cache.read()) { friendsSnapshot.read().orEmpty() }
    }
    var friend by remember(friendId) { mutableStateOf(initial?.friend) }
    var statistics by remember(friendId) { mutableStateOf(initial?.statistics) }
    var isLoading by remember(friendId) { mutableStateOf(true) }
    var errorMessage by remember(friendId) { mutableStateOf<String?>(null) }
    var invitationError by remember(friendId) { mutableStateOf<String?>(null) }
    var resent by remember(friendId) { mutableIntStateOf(0) }
    SuccessTap(resent)
    var friendsOfFriend by remember(friendId) { mutableStateOf(initial?.people.orEmpty()) }
    val writes = remember(friendId) { Mutex() }

    /** Marks the latest load: an earlier one never lands over it. */
    var generation by remember(friendId) { mutableIntStateOf(0) }

    suspend fun persist() = writes.withLock {
        val page = friend?.let { FriendPageSnapshot(it, statistics, friendsOfFriend) }
        withContext(Dispatchers.IO) {
            if (page == null) cache.forget() else cache.write(page)
        }
    }

    suspend fun load() = supervisorScope {
        generation += 1
        val requested = generation
        // Keep the last people when only the rail fails.
        launch {
            try {
                val people = client.friendsOf(friendId)
                if (requested != generation) return@launch
                friendsOfFriend = people
                if (friend != null) persist()
            } catch (failure: Exception) {
                if (isCancellation(failure)) throw failure
                reportError(failure)
            }
        }
        val fetched = async { client.statistics(friendId) }
        try {
            val current = client.friends().firstOrNull { it.userId == friendId }
            val shownStatistics = if (current == null) null else fetched.await()
            if (requested != generation) {
                fetched.cancel()
                return@supervisorScope
            }
            if (current == null) {
                fetched.cancel()
                friend = null
                statistics = null
                friendsOfFriend = emptyList()
                errorMessage = L("Ce lecteur ne partage plus sa bibliothèque avec vous.")
            } else {
                statistics = shownStatistics
                friend = current
                errorMessage = null
            }
            persist()
        } catch (error: Exception) {
            fetched.cancel()
            if (isCancellation(error)) throw error
            if (requested == generation) errorMessage = reportError(error)
        } finally {
            if (requested == generation) isLoading = false
        }
    }
    LaunchedEffect(friendId) { load() }
    // A cover picked on a page opened from here is drawn on the way back.
    ReloadsOnWideChange { load() }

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
                    val person = friendsOfFriend.firstOrNull { it.id == action.person.id && (it.canInvite || it.canResend) }
                    if (person != null && person.canResend) {
                        // Nothing to draw: a success haptic says it left, and a refusal leaves them invited.
                        resent += 1
                        try {
                            client.inviteFriendOfFriend(friendId, requireNotNull(person.userId))
                        } catch (failure: Exception) {
                            if (isCancellation(failure)) throw failure
                            invitationError = reportError(failure)
                        }
                    } else if (person != null) {
                        fun update(next: FriendOfFriend) {
                            friendsOfFriend = friendsOfFriend.map { if (it.id == next.id) next else it }
                        }
                        update(person.copy(sending = true))
                        try {
                            client.inviteFriendOfFriend(friendId, requireNotNull(person.userId))
                            update(person.copy(invited = true))
                            persist()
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

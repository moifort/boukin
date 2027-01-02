package com.polyforms.boukin.features.friends.components.pages

import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.features.home.daysAgo
import com.polyforms.boukin.features.friends.FriendShelfFilter
import com.polyforms.boukin.features.library.BookShelf
import com.polyforms.boukin.shared.book.backdropFrame
import com.polyforms.boukin.shared.platform.pageEndRoom

import androidx.compose.foundation.background
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.key
import com.polyforms.boukin.shared.components.atoms.AccountAvatarView
import com.polyforms.boukin.shared.components.atoms.CoverTags
import com.polyforms.boukin.shared.components.organisms.BookCover
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.statusBars
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.friends.Friend
import com.polyforms.boukin.features.friends.FriendBook
import com.polyforms.boukin.features.friends.FriendProfile
import com.polyforms.boukin.features.friends.FriendsFixtures
import com.polyforms.boukin.features.friends.FriendsShelf
import com.polyforms.boukin.features.friends.FriendsShelfEntry
import com.polyforms.boukin.features.friends.components.organisms.FriendAvatarItem
import com.polyforms.boukin.features.friends.components.organisms.FriendAvatarPicker
import com.polyforms.boukin.features.friends.components.organisms.FriendsEmptyInvite
import com.polyforms.boukin.features.friends.components.organisms.FriendsRail
import com.polyforms.boukin.features.friends.components.organisms.FriendsRailItem
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.CoverBackdrop
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinDivider
import com.polyforms.boukin.shared.components.styles.BoukinTheme
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable
import kotlinx.coroutines.launch
import java.time.Instant

/** Everything the Amis tab can ask for. */
sealed interface FriendsAction {
    data class Toggle(val friendId: String) : FriendsAction
    data class OpenBook(val entry: FriendsShelfEntry) : FriendsAction
    data class OpenMyBook(val book: FriendBook) : FriendsAction
    /** One friend's "Livres", under what the rail tapped shows. */
    data class OpenLibrary(val friend: Friend, val filter: FriendShelfFilter) : FriendsAction

    /** A friend's own page, from their row or their avatar's long press. */
    data class OpenFriend(val friend: Friend) : FriendsAction
    data object Invite : FriendsAction

    /** A friend's avatar held, "Retirer" chosen and confirmed. */
    data class Remove(val friendId: String) : FriendsAction
    data object Refresh : FriendsAction
}

/**
 * The avatars filter the shelves. One friend picked: their readings as a vertical pager over the
 * rails. Nobody picked: a rail of each friend's latest reading leads the rails.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FriendsPage(
    friends: List<Friend>,
    selected: String?,
    shelf: FriendsShelf,
    soleFriend: Friend?,
    myShelf: FriendProfile?,
    hasNoFriend: Boolean,
    isWaiting: Boolean,
    loadFailed: String?,
    isInviting: Boolean,
    modifier: Modifier = Modifier,
    welcomed: String? = null,
    scroll: NestedScrollConnection? = null,
    onAction: suspend (FriendsAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: FriendsAction) {
        scope.launch { onAction(action) }
    }
    var refreshing by remember { mutableStateOf(false) }
    Box(modifier.fillMaxSize().background(Boukin.colors.background)) {
        when {
            loadFailed != null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                FailureState(L("Amis indisponibles"), loadFailed) { onAction(FriendsAction.Refresh) }
            }
            else -> PullToRefreshBox(
                refreshing,
                onRefresh = {
                    refreshing = true
                    scope.launch {
                        onAction(FriendsAction.Refresh)
                        refreshing = false
                    }
                },
                Modifier.fillMaxSize(),
            ) {
                Column(
                    Modifier
                        .fillMaxSize()
                        .then(if (scroll != null) Modifier.nestedScroll(scroll) else Modifier)
                        .verticalScroll(rememberScrollState()),
                ) {
                    // The bar's room: the page's colours run under it, its rows start below it.
                    val top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 56.dp
                    if (hasNoFriend) {
                        FriendsEmptyInvite(myShelf, isInviting, onInvite = { onAction(FriendsAction.Invite) }, onOpenMyBook = { send(FriendsAction.OpenMyBook(it)) }, top = top)
                    } else {
                        Content(friends, selected, shelf, soleFriend, welcomed, top, isWaiting, ::send)
                    }
                }
            }
        }
        if (isWaiting) CircularProgressIndicator(Modifier.align(Alignment.TopCenter).padding(top = 120.dp))
    }
}

@Composable
private fun Content(friends: List<Friend>, selected: String?, shelf: FriendsShelf, soleFriend: Friend?, welcomed: String?, top: Dp, waiting: Boolean, send: (FriendsAction) -> Unit) {
    val pager = key(selected) { rememberPagerState { shelf.reading.size } }
    val ground = Boukin.colors.background
    val sharesNothing = sharesNothing(friends, shelf, soleFriend)
    val isOne = soleFriend != null
    // Every friend shown: each one's latest reading, the most recently active first.
    val latestReadings = remember(shelf, isOne) { if (isOne) emptyList() else shelf.latestReadingPerFriend() }
    Box(Modifier.fillMaxWidth()) {
        // The colours under the avatars: the book in view, or the latest reading of the friend active
        // last when every friend is shown; else the first of any rail.
        val reading = if (isOne) shelf.reading.getOrNull(pager.currentPage) else latestReadings.firstOrNull()
        val backdrop = (reading ?: shelf.finished.firstOrNull() ?: shelf.liked.firstOrNull() ?: shelf.pile.firstOrNull())?.book?.book?.coverURL
        // iOS's 760 points raised by 300: what is left of it below the bar.
        CoverBackdrop(backdrop, Modifier.backdropFrame(top + 460.dp), fadeHeight = 160.dp, ground = ground)
        Column(Modifier.fillMaxWidth().padding(top = top + 4.dp, bottom = pageEndRoom()), verticalArrangement = Arrangement.spacedBy(30.dp)) {
            BoukinTheme(dark = Boukin.colors.isDark) {
                // Over the rails, so a welcome's confetti fall in front of them.
                Column(Modifier.zIndex(1f), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    FriendAvatarPicker(
                        friends.map { FriendAvatarItem(it.userId, it.displayName, it.avatar) },
                        selected,
                        welcomed = welcomed,
                        onRemove = { send(FriendsAction.Remove(it)) },
                        onOpen = { id -> friends.firstOrNull { it.userId == id }?.let { send(FriendsAction.OpenFriend(it)) } },
                    ) { send(FriendsAction.Toggle(it)) }
                }
            }
            // One friend shown: their readings as a pager. Every friend shown: a rail of each one's
            // latest reading, with the others.
            if (soleFriend == null) {
                // Nothing over the rails.
            } else if (shelf.reading.isNotEmpty()) {
                VerticalPager(pager, Modifier.fillMaxWidth().height(180.dp), key = { shelf.reading[it].id }) { index ->
                    val entry = shelf.reading[index]
                    ReadingHero(entry, friends.firstOrNull { it.userId == entry.friendId }, index, shelf.reading.size, send)
                }
            } else if (shelf.finished.isNotEmpty()) {
                val last = shelf.finished.first()
                ReadingHero(last, friends.firstOrNull { it.userId == last.friendId }, 0, 0, send)
            } else if (!waiting) {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    if (!sharesNothing) Text(L("Aucune lecture en cours"), color = Boukin.colors.secondaryLabel)
                    ProfileButton(soleFriend, send)
                }
            }
            if (sharesNothing) {
                NothingShared(soleFriend, Modifier.padding(top = 60.dp))
            } else {
                Rails(shelf, friends, soleFriend, send, reading = latestReadings, onSeeAll = soleFriend?.let { friend -> { filter -> send(FriendsAction.OpenLibrary(friend, filter)) } })
            }
        }
    }
}

/**
 * Nobody shown shares a single book: what the friends list counts, the books kept to themselves
 * left out. The rails must be empty too, so a count that lags never hides books on screen.
 */
private fun sharesNothing(friends: List<Friend>, shelf: FriendsShelf, soleFriend: Friend?): Boolean {
    if (!shelf.isEmpty || friends.isEmpty()) return false
    if (soleFriend != null) return soleFriend.bookCount == 0
    return friends.all { it.bookCount == 0 }
}

@Composable
private fun NothingShared(soleFriend: Friend?, modifier: Modifier = Modifier) {
    if (soleFriend != null) {
        EmptyState("book.pages", L("Aucun livre"), L("%@ ne partage encore aucun livre avec vous.", soleFriend.displayName), modifier)
    } else {
        EmptyState("book.pages", L("Aucun livre"), L("Vos amis ne partagent encore aucun livre avec vous."), modifier)
    }
}

/**
 * [reading] leads the others when every friend is shown: their latest reading each. One friend
 * shown speaks of them in the singular, several in the plural.
 */
@Composable
private fun Rails(shelf: FriendsShelf, friends: List<Friend>, soleFriend: Friend?, send: (FriendsAction) -> Unit, reading: List<FriendsShelfEntry>, onSeeAll: ((FriendShelfFilter) -> Unit)? = null) {
    val isOne = soleFriend != null
    Rail(L("En cours de lecture"), reading, PosterLabel.Context.RECENT, friends, isOne, send, onSeeAll?.let { { it(FriendShelfFilter.Status(ReadingStatus.READING)) } })
    // Four stars and up, or a heart: the foot says which.
    Rail(soleFriend?.let { L("%@ a aimé", it.displayName) } ?: L("Ils ont aimé"), shelf.liked, PosterLabel.Context.READ, friends, isOne, send, onSeeAll?.let { { it(FriendShelfFilter.Liked) } })
    Rail(if (isOne) L("Sur sa pile") else L("Sur leur pile"), shelf.pile, PosterLabel.Context.PILE, friends, isOne, send, onSeeAll?.let { { it(FriendShelfFilter.Status(ReadingStatus.TO_READ)) } })
    Rail(L("Terminés récemment"), shelf.finished, PosterLabel.Context.READ, friends, isOne, send, onSeeAll?.let { { it(FriendShelfFilter.Status(ReadingStatus.READ)) } })
}

@Composable
private fun Rail(title: String, entries: List<FriendsShelfEntry>, context: PosterLabel.Context, friends: List<Friend>, isOne: Boolean, send: (FriendsAction) -> Unit, onSeeAll: (() -> Unit)?) {
    if (entries.isEmpty()) return
    FriendsRail(
        title,
        entries.map { entry ->
            FriendsRailItem(
                entry.id,
                entry.book.book,
                PosterLabel.of(entry.book.book, context),
                if (isOne) null else entry.friendName ?: L("Un lecteur"),
                entry.avatar(friends),
            )
        },
        onSeeAll = onSeeAll,
    ) { item -> entries.firstOrNull { it.id == item.id }?.let { send(FriendsAction.OpenBook(it)) } }
}

@Composable
private fun ProfileButton(friend: Friend, send: (FriendsAction) -> Unit) {
    val name = friend.firstName.orEmpty()
    val title = when {
        name.isBlank() -> L("Voir la fiche")
        name.first().lowercaseChar() in "aeiouyàâäéèêëîïôöùûüh" -> L("Voir la fiche d’%@", name)
        else -> L("Voir la fiche de %@", name)
    }
    Row(Modifier.background(Boukin.colors.label.copy(alpha = 0.1f), CircleShape)
        .plainClickable { send(FriendsAction.OpenFriend(friend)) }.padding(5.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        AccountAvatarView(friend.avatar, friend.displayName, 34.dp)
        Text(title, style = Boukin.type.subheadline, maxLines = 1, color = Boukin.colors.label)
        Icon(Symbol("chevron.right"), null, Modifier.size(12.dp), tint = Boukin.colors.secondaryLabel)
    }
}

@Composable
private fun ReadingHero(entry: FriendsShelfEntry, owner: Friend?, index: Int, count: Int, send: (FriendsAction) -> Unit) {
    val book = entry.book.book
    Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically) {
        BookCover(book, 108.dp, Modifier.plainClickable { send(FriendsAction.OpenBook(entry)) }, showsAudioTag = false, isBound = true)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Column(Modifier.fillMaxWidth().plainClickable { send(FriendsAction.OpenBook(entry)) }) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (count == 0) L("Entre deux lectures") else if (count == 1) L("Lecture en cours") else L("En cours · %lld sur %lld", index + 1, count),
                        style = Boukin.type.footnote, color = Boukin.colors.label, maxLines = 1)
                    CoverTags(book, isFrosted = false)
                }
                Text(book.title, style = Boukin.type.title2, maxLines = 2, color = Boukin.colors.label)
                Text(listOfNotNull(book.authorLine, book.series?.volume?.let { L("Tome %lld", it) }).joinToString(" · "),
                    style = Boukin.type.subheadline, color = Boukin.colors.secondaryLabel, maxLines = 1)
            }
            if (count > 0) {
                val duration = (book.startedAt ?: book.shelvedAt)?.let { PosterLabel.readingFor(it, Instant.now()) }
                    ?: PosterLabel.of(book, PosterLabel.Context.RECENT).caption
                Text(duration, style = Boukin.type.footnote, color = Boukin.colors.secondaryLabel, maxLines = 1)
            }
            if (count == 0) (book.finishedAt ?: book.shelvedAt)?.daysAgo()?.let { days ->
                Text(when (days) {
                    0 -> L("Terminé aujourd'hui")
                    1 -> L("Terminé hier")
                    else -> L("Terminé il y a %lld jours", days)
                }, style = Boukin.type.footnote, color = Boukin.colors.secondaryLabel)
            }
            owner?.let { ProfileButton(it, send) }
        }
        if (count > 1) Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val start = (index - 3).coerceIn(0, (count - 7).coerceAtLeast(0))
            for (page in start until minOf(start + 7, count)) {
                Box(Modifier.width(6.dp).height(if (page == index) 20.dp else 6.dp)
                    .background(Boukin.colors.label.copy(alpha = if (page == index) 1f else 0.35f), CircleShape))
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun FriendsPagePreview() = PreviewSurface(dark = true) {
    FriendsPage(FriendsFixtures.friends, null, FriendsFixtures.shelf, null, null, hasNoFriend = false, isWaiting = false, loadFailed = null, isInviting = false) {}
}

@Preview(showBackground = true)
@Composable
private fun FriendsPageOneFriendPreview() = PreviewSurface(dark = true) {
    FriendsPage(
        FriendsFixtures.friends, "sophie", FriendsFixtures.shelf.narrowed(listOf("sophie")), FriendsFixtures.friends[1], null,
        hasNoFriend = false, isWaiting = false, loadFailed = null, isInviting = false,
    ) {}
}

@Preview(showBackground = true)
@Composable
private fun FriendsPageNoFriendPreview() = PreviewSurface(dark = true) {
    FriendsPage(emptyList(), null, FriendsShelf(), null, DebugFixtures.myShelf, hasNoFriend = true, isWaiting = false, loadFailed = null, isInviting = false) {}
}

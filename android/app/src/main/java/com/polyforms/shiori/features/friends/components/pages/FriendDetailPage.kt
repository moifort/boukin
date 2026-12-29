package com.polyforms.shiori.features.friends.components.pages

import com.polyforms.shiori.shared.components.molecules.heroBarEdge
import androidx.compose.runtime.remember
import com.polyforms.shiori.features.home.components.organisms.foldsEnlargedYearOnTap
import com.polyforms.shiori.features.home.components.organisms.EnlargedYearPageTaps
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.friends.Friend
import com.polyforms.shiori.features.friends.FriendOfFriend
import com.polyforms.shiori.features.friends.FriendStatistics
import com.polyforms.shiori.features.friends.FriendsFixtures
import com.polyforms.shiori.features.friends.components.organisms.FriendsOfFriendRail
import com.polyforms.shiori.features.home.HomeFixtures
import com.polyforms.shiori.features.home.components.pages.StatisticsPart
import com.polyforms.shiori.features.home.components.pages.StatisticsSections
import com.polyforms.shiori.features.library.BookShelf
import com.polyforms.shiori.features.library.components.organisms.LibraryLinkRow
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.DateText
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.book.backdropFrame
import com.polyforms.shiori.shared.book.CoverBackdrop
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import com.polyforms.shiori.shared.grouped
import com.polyforms.shiori.shared.platform.pageEndRoom
import kotlinx.coroutines.launch
import java.time.LocalDate

/** Everything a friend's page can ask for. */
sealed interface FriendAction {
    /** A cover of their statistics' years. */
    data class OpenBook(val book: Book) : FriendAction
    data object OpenLoved : FriendAction
    data object OpenLibrary : FriendAction
    data object OpenSeries : FriendAction
    data object OpenPile : FriendAction
    data object OpenWishlist : FriendAction

    /** One of their friends who is the reader's too. */
    data class Invite(val person: FriendOfFriend) : FriendAction
    data class OpenFriend(val person: FriendOfFriend) : FriendAction
    data object Refresh : FriendAction
}

private val PortraitSize = 160.dp

/**
 * A friend's page, drawn as an author's or a narrator's is: their avatar over the cover they are
 * reading blurred, their first name, since when the two share, their figures, the bars of their
 * books by year; the rows of their books, series, pile and wishlist, the people they share with,
 * then every year they read as its covers. Dark, as the statistics are drawn.
 */
@Composable
fun FriendDetailPage(
    name: String,
    avatar: AccountAvatar,
    /** Null until the friends list answered, or for somebody no longer a friend. */
    friend: Friend?,
    /** The cover their avatar stands on: the book they are reading. */
    backdropURL: String?,
    /** Null while it loads, or when it failed: the page stops at the rows. */
    statistics: FriendStatistics?,
    isLoading: Boolean,
    errorMessage: String?,
    /** The people they share with, the reader aside; empty draws no rail. */
    friendsOfFriend: List<FriendOfFriend> = emptyList(),
    /** The previews': the year enlarged on the first frame. */
    shownEnlargedYear: Int? = null,
    onAction: suspend (FriendAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: FriendAction) {
        scope.launch { onAction(action) }
    }
    // Dark in both schemes: its statistics are drawn white on black.
    ShioriTheme(dark = true) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            when {
                friend != null -> Content(friend, avatar, backdropURL, statistics, friendsOfFriend, shownEnlargedYear, ::send)
                // Opened from an avatar: the hero is there on the first frame.
                isLoading -> Column(Modifier.fillMaxSize().heroBarEdge(Color.Black).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Portrait(avatar, name)
                    Text(name, Modifier.padding(horizontal = 20.dp), style = Shiori.type.title, color = Color.White, textAlign = TextAlign.Center)
                    CircularProgressIndicator(Modifier.padding(top = 28.dp), color = Color.White)
                }
                else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    FailureState(L("Fiche indisponible"), errorMessage ?: L("Ce lecteur ne partage plus sa bibliothèque avec vous.")) { onAction(FriendAction.Refresh) }
                }
            }
        }
    }
}

@Composable
private fun Portrait(avatar: AccountAvatar, name: String) {
    AccountAvatarView(avatar, name, PortraitSize, Modifier.padding(top = 128.dp).shadow(18.dp, CircleShape))
}

@OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
@Composable
private fun Content(
    friend: Friend,
    avatar: AccountAvatar,
    backdropURL: String?,
    statistics: FriendStatistics?,
    friendsOfFriend: List<FriendOfFriend>,
    shownEnlargedYear: Int?,
    send: (FriendAction) -> Unit,
) {
    val scroll = rememberScrollState()
    val taps = remember { EnlargedYearPageTaps() }
    Column(
        Modifier.fillMaxSize().foldsEnlargedYearOnTap(taps).heroBarEdge(Color.Black).verticalScroll(scroll).padding(bottom = pageEndRoom() + 32.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        Box(Modifier.fillMaxWidth()) {
            CoverBackdrop(backdropURL, Modifier.backdropFrame(600.dp), fadeHeight = 240.dp, ground = Color.Black)
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Portrait(avatar, friend.displayName)
                Column(Modifier.padding(horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(friend.displayName, style = Shiori.type.title, color = Color.White, textAlign = TextAlign.Center)
                    val since = DateText.monthLongYear(DateText.local(friend.since))
                    Text(L("Amis depuis %@", since), style = Shiori.type.subheadline, color = Color.White.copy(alpha = 0.75f))
                }
                Figures(friend, statistics, Modifier.padding(horizontal = 20.dp).padding(top = 4.dp))
            }
        }
        statistics?.let { StatisticsSections(it.dashboard, it.years, { book -> send(FriendAction.OpenBook(book)) }, booksOnly = true, parts = setOf(StatisticsPart.CHART)) }
        // What the Amis tab's rows opened: their books, series, pile and wishlist.
        Column(Modifier.padding(horizontal = 20.dp).semantics { testTagsAsResourceId = true }) {
            LibraryLinkRow("heart", BookShelf.LOVED.title) { send(FriendAction.OpenLoved) }
            LibraryLinkRow("book.pages", L("Livres"), Modifier.testTag("friend-library")) { send(FriendAction.OpenLibrary) }
            LibraryLinkRow("square.stack", L("Séries"), Modifier.testTag("friend-series")) { send(FriendAction.OpenSeries) }
            LibraryLinkRow("books.vertical", BookShelf.TO_READ.title, Modifier.testTag("friend-pile")) { send(FriendAction.OpenPile) }
            LibraryLinkRow("bookmark", L("Liste d'envies")) { send(FriendAction.OpenWishlist) }
        }
        AnimatedVisibility(friendsOfFriend.isNotEmpty(), enter = fadeIn(), exit = fadeOut()) {
            Box(Modifier.padding(top = 10.dp)) {
                FriendsOfFriendRail(friend.displayName, friendsOfFriend, onInvite = { send(FriendAction.Invite(it)) }) { send(FriendAction.OpenFriend(it)) }
            }
        }
        statistics?.let {
            // Show four years before « Voir plus » unfolds the rest.
            Box(Modifier.padding(top = 10.dp)) {
                StatisticsSections(it.dashboard, it.years, { book -> send(FriendAction.OpenBook(book)) }, booksOnly = true, parts = setOf(StatisticsPart.YEARS), firstYears = 4, scroll = scroll, pageTaps = taps, shownEnlargedYear = shownEnlargedYear)
            }
        }
    }
}

/**
 * Their shelf in figures, spread across the width as an author's are: the books shared, read this
 * year, on the pile, hearted. Once their statistics are in, the year, the pile and the hearts are
 * theirs, so the hero and the bars under it never disagree.
 */
@Composable
private fun Figures(friend: Friend, statistics: FriendStatistics?, modifier: Modifier) {
    val dashboard = statistics?.dashboard
    val year = dashboard?.currentYear ?: LocalDate.now().year
    val items = listOf(
        friend.bookCount to if (friend.bookCount > 1) L("livres") else L("livre"),
        (dashboard?.readThisYear ?: friend.readThisYear) to L("lus en %@", year.toString()),
        (dashboard?.toReadCount ?: friend.toReadCount) to L("à lire"),
        (dashboard?.favoriteCount ?: friend.favoriteCount) to L("coups de cœur"),
    )
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.Top) {
        items.forEach { (value, label) ->
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(value.grouped(), style = Shiori.type.headline, color = Color.White)
                Text(label.uppercase(), style = Shiori.type.caption2.copy(fontWeight = FontWeight.SemiBold), color = Color.White.copy(alpha = 0.6f), maxLines = 1)
            }
        }
    }
}

@Preview(showBackground = true, heightDp = 1600)
@Composable
private fun FriendDetailPagePreview() = PreviewSurface(dark = true) {
    val friend = FriendsFixtures.friends.first()
    FriendDetailPage(
        friend.displayName, friend.avatar, friend,
        backdropURL = null,
        statistics = FriendStatistics(DebugFixtures.dashboard, HomeFixtures.readingYears),
        isLoading = false, errorMessage = null, friendsOfFriend = FriendsFixtures.friendsOfFriend,
    ) {}
}

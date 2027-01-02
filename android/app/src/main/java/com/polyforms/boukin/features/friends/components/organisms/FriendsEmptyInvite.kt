package com.polyforms.boukin.features.friends.components.organisms

import com.polyforms.boukin.shared.components.styles.ActionButton
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import com.polyforms.boukin.shared.book.backdropFrame
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.friends.FriendBook
import com.polyforms.boukin.features.friends.FriendProfile
import com.polyforms.boukin.features.onboarding.LocalAccount
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.CoverBackdrop
import com.polyforms.boukin.shared.book.PosterCover
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.components.atoms.AccountAvatarView
import com.polyforms.boukin.shared.components.atoms.AsyncActionButton
import com.polyforms.boukin.shared.components.molecules.RowHeader
import com.polyforms.boukin.shared.components.molecules.RowHeaderStyle
import com.polyforms.boukin.shared.components.styles.ActionLabel
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinTheme
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable

/**
 * The Amis tab without a friend: the reader's avatar among empty places, a line on what sharing
 * gives, the invitation, and what their friends will see of their shelf.
 */
@Composable
fun FriendsEmptyInvite(myShelf: FriendProfile?, isInviting: Boolean, onInvite: suspend () -> Unit, onOpenMyBook: (FriendBook) -> Unit, top: Dp = 0.dp) {
    val account = LocalAccount.current
    val shown = shownOf(myShelf)
    val ground = Boukin.colors.background
    Column(Modifier.fillMaxWidth().padding(bottom = 32.dp)) {
        Box(Modifier.fillMaxWidth()) {
            // iOS's 760 points raised by 300, under the bar's room [top].
            CoverBackdrop(shown.firstOrNull()?.book?.coverURL, Modifier.backdropFrame(top + 460.dp), fadeHeight = 160.dp, ground = ground)
            BoukinTheme(dark = Boukin.colors.isDark) {
                Column(Modifier.fillMaxWidth().padding(top = top).padding(horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    val scope = rememberCoroutineScope()
                    val invite: () -> Unit = { if (!isInviting) scope.launch { onInvite() } }
                    Row(
                        Modifier.padding(top = 24.dp).clearAndSetSemantics {},
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Place(54.dp, faded = true, invite)
                        Place(66.dp, faded = false, invite)
                        Box(Modifier.border(3.dp, Color.White, CircleShape).padding(3.dp)) {
                            AccountAvatarView(account.avatar, account.firstName, 84.dp)
                        }
                        Place(66.dp, faded = false, invite)
                        Place(54.dp, faded = true, invite)
                    }
                    Text(
                        L("Lire, c’est mieux à plusieurs"),
                        style = Boukin.type.title.copy(fontWeight = FontWeight.Bold),
                        color = Boukin.colors.label,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(top = 26.dp),
                    )
                    Text(
                        L("Invitez un ami : vous verrez ce qu’il lit, ce qu’il a adoré et ce qui l’attend sur sa pile. Il verra vos livres en retour."),
                        style = Boukin.type.callout,
                        color = Boukin.colors.secondaryLabel,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(top = 10.dp).padding(horizontal = 16.dp),
                    )
                    // The app's white action: its press, and while the link is made the shared ring, never greyed.
                    ActionButton(
                        invite,
                        Modifier.padding(top = 24.dp),
                        height = 44.dp,
                        working = isInviting,
                    ) { ActionLabel(L("Inviter un ami"), "person.badge.plus", 44.dp) }
                }
            }
        }
        if (shown.isNotEmpty()) {
            Column(Modifier.fillMaxWidth().padding(top = 34.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                RowHeader(L("Ce qu’ils verront de vous"), Modifier.padding(horizontal = 20.dp), style = RowHeaderStyle.INLINE)
                LazyRow(contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(13.dp)) {
                    items(shown, key = { it.id }) { book ->
                        Box(Modifier.plainClickable { onOpenMyBook(book) }) {
                            PosterCover(book.book, PosterLabel.of(book.book, PosterLabel.Context.RECENT))
                        }
                    }
                }
            }
        }
    }
}

/** The reader's shelf as a friend first meets it: what they read now, what they hearted, what waits; each book once. */
private fun shownOf(myShelf: FriendProfile?): List<FriendBook> {
    myShelf ?: return emptyList()
    return (myShelf.reading + myShelf.favorites + myShelf.pile).distinctBy { it.id }.take(12)
}

/**
 * An empty place beside the reader: a dashed circle around a plus. It reads as a button, so it is
 * one: it sends the same invitation, whose wait shows on the button below. TalkBack keeps to that
 * button, the places saying nothing more.
 */
@Composable
private fun Place(size: Dp, faded: Boolean, onInvite: () -> Unit) {
    Box(
        Modifier
            .size(size)
            .graphicsLayer { alpha = if (faded) 0.6f else 1f }
            .plainClickable(onClick = onInvite)
            .background(Color.Black.copy(alpha = 0.25f), CircleShape)
            .drawBehind {
                val stroke = 1.5.dp.toPx()
                drawCircle(
                    Color.White.copy(alpha = 0.35f),
                    radius = this.size.minDimension / 2 - stroke / 2,
                    center = Offset(this.size.width / 2, this.size.height / 2),
                    style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))),
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(Symbol("plus"), null, Modifier.size(size * 0.28f), tint = Boukin.colors.secondaryLabel)
    }
}

@Preview(showBackground = true)
@Composable
private fun FriendsEmptyInvitePreview() = PreviewSurface(dark = true) {
    FriendsEmptyInvite(DebugFixtures.myShelf, isInviting = false, onInvite = {}, onOpenMyBook = {})
}

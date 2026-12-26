package com.polyforms.shiori.features.friends.components.organisms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.friends.FriendOfFriend
import com.polyforms.shiori.features.friends.FriendsFixtures
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.plainClickable

private val AvatarSize = 64.dp

/**
 * The people a friend shares with who agreed to it, on the friend's page: an avatar and a first name
 * each. One of the reader's friends opens their page; anybody else is offered the reader's
 * invitation, sent once confirmed and said under their name, and offered again once it went.
 */
@Composable
fun FriendsOfFriendRail(
    /** The friend whose page this is, for TalkBack. */
    name: String,
    people: List<FriendOfFriend>,
    onInvite: (FriendOfFriend) -> Unit = {},
    onOpen: (FriendOfFriend) -> Unit,
) {
    Column {
        Text(L("Amis"), Modifier.padding(start = 20.dp, bottom = 12.dp), style = Shiori.type.title2, color = Shiori.colors.label)
        LazyRow(
            Modifier.semantics { contentDescription = L("Les amis de %@", name) },
            contentPadding = PaddingValues(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.Top,
        ) {
            items(people, key = { it.id }) { person ->
                var confirming by remember { mutableStateOf(person.confirming) }
                Column(
                    Modifier
                        .width(AvatarSize + 12.dp)
                        .plainClickable(
                            enabled = person.mutual || person.canInvite || person.canResend,
                            onClickLabel = if (person.canResend) L("Renvoie l’invitation à partager vos bibliothèques") else null,
                        ) {
                            if (person.mutual) onOpen(person) else confirming = true
                        }
                        .semantics(mergeDescendants = true) {},
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box {
                        AccountAvatarView(person.avatar, person.firstName, AvatarSize)
                        if (!person.mutual) Text(if (person.invited) "✓" else if (person.sending) "…" else "+",
                            Modifier.align(Alignment.BottomEnd), color = Shiori.colors.label, style = Shiori.type.title2)
                        DropdownMenu(expanded = confirming, onDismissRequest = { confirming = false }) {
                            Text(
                                if (person.invited) L("Renvoyer l’invitation à %@ ?", person.displayName) else L("Inviter %@ ?", person.displayName),
                                Modifier.padding(16.dp),
                            )
                            DropdownMenuItem(text = { Text(if (person.invited) L("Renvoyer") else L("Envoyer l’invitation")) }, onClick = {
                                confirming = false
                                onInvite(person)
                            })
                        }
                    }
                    Text(person.displayName, style = Shiori.type.caption.copy(fontWeight = FontWeight.Medium), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (person.invited) Text(L("Invitation envoyée"), style = Shiori.type.caption2, color = Shiori.colors.secondaryLabel, maxLines = 2)
                    if (person.mutual) Text(L("En commun"), style = Shiori.type.caption2, color = Shiori.colors.secondaryLabel, maxLines = 1)
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun FriendsOfFriendRailPreview() = PreviewSurface(dark = true) {
    FriendsOfFriendRail("Camille", FriendsFixtures.friendsOfFriend) {}
}

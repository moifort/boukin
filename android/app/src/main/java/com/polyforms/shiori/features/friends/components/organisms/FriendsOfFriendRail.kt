package com.polyforms.shiori.features.friends.components.organisms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
 * The people a friend shares with, under the rows of their page, untitled: an avatar and a first
 * name each, the reader's own friends first. One of the reader's friends opens their page; the
 * others are only shown.
 */
@Composable
fun FriendsOfFriendRail(
    /** The friend whose page this is, for TalkBack. */
    name: String,
    people: List<FriendOfFriend>,
    onOpen: (FriendOfFriend) -> Unit,
) {
    LazyRow(
        // Untitled: the page around it names whose friends they are.
        Modifier.semantics { contentDescription = L("Les amis de %@", name) },
        contentPadding = PaddingValues(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.Top,
    ) {
        items(people, key = { it.id }) { person ->
            Column(
                Modifier
                    .width(AvatarSize + 12.dp)
                    .then(if (person.mutual) Modifier.plainClickable { onOpen(person) } else Modifier)
                    .semantics(mergeDescendants = true) {},
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                AccountAvatarView(person.avatar, person.firstName, AvatarSize)
                Text(person.displayName, style = Shiori.type.caption.copy(fontWeight = FontWeight.Medium), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                // The reader's friend too: said under the name.
                if (person.mutual) Text(L("En commun"), style = Shiori.type.caption2, color = Shiori.colors.secondaryLabel, maxLines = 1)
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun FriendsOfFriendRailPreview() = PreviewSurface(dark = true) {
    FriendsOfFriendRail("Camille", FriendsFixtures.friendsOfFriend) {}
}

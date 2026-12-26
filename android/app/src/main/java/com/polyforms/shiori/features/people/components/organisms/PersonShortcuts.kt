package com.polyforms.shiori.features.people.components.organisms

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.people.KnownPerson
import com.polyforms.shiori.features.people.PeopleFixtures
import com.polyforms.shiori.shared.CoverImage
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.plainClickable

private val avatarSize = 50.dp

/**
 * Faces to tap instead of typing a name. Whoever is named wears the ring « Partager avec un ami »
 * draws around its picks, the others fade, and a second tap takes the name back.
 */
@Composable
fun PersonShortcuts(
    people: List<KnownPerson>,
    /** The id of whoever the field names, if one of them. */
    named: String?,
    onTap: (KnownPerson) -> Unit,
) {
    val haptics = LocalHapticFeedback.current
    var felt by remember { mutableStateOf(named) }
    LaunchedEffect(named) {
        if (felt != named) haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
        felt = named
    }
    // One line for everybody when nobody has a last name to set under the first.
    val hasLastNames = people.any { partsOf(it).second != null }
    LazyRow(contentPadding = PaddingValues(horizontal = 9.dp, vertical = 2.dp)) {
        items(people, key = { it.id }) { person ->
            Tile(person, isNamed = person.id == named, isFaded = named != null && person.id != named, hasLastNames, Modifier.animateItem()) { onTap(person) }
        }
    }
}

@Composable
private fun Tile(person: KnownPerson, isNamed: Boolean, isFaded: Boolean, hasLastNames: Boolean, modifier: Modifier, onTap: () -> Unit) {
    val colors = Shiori.colors
    val (first, last) = partsOf(person)
    val scale by animateFloatAsState(if (isNamed) 1.04f else 1f, spring(dampingRatio = 0.62f, stiffness = 385f), label = "named")
    val fade by animateFloatAsState(if (isFaded) 0.4f else 1f, label = "faded")
    val ring by animateColorAsState(if (isNamed) colors.label else Color.Transparent, label = "ring")
    val ink by animateColorAsState(if (isFaded) colors.secondaryLabel else colors.label, label = "ink")
    Column(
        modifier
            .width(avatarSize + 22.dp)
            .plainClickable(onClick = onTap)
            .testTag("person-shortcut-${person.id}")
            .clearAndSetSemantics {
                contentDescription = person.name
                role = Role.Button
                selected = isNamed
                onClick { onTap(); true }
            }
            .padding(horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .padding(bottom = 5.dp)
                .graphicsLayer { scaleX = scale; scaleY = scale }
                .border(2.dp, ring, CircleShape)
                .padding(4.dp)
                .graphicsLayer { alpha = fade },
        ) { Disc(person) }
        Text(first, style = Shiori.type.caption.copy(fontWeight = FontWeight.SemiBold), color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        // Holds its line for everybody once one of them has a last name.
        if (hasLastNames) Text(last ?: " ", style = Shiori.type.caption2, color = colors.secondaryLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun Disc(person: KnownPerson) {
    val picture = person.pictureURL
    if (!person.isAccount) {
        AccountAvatarView(person.avatar, person.name, avatarSize)
    } else if (picture != null) {
        CoverImage(picture, Modifier.size(avatarSize).clip(CircleShape), loading = { AccountInitial(person.name) }, fallback = { AccountInitial(person.name) })
    } else {
        AccountInitial(person.name)
    }
}

/** An account's first letter, its "@" set aside. */
@Composable
private fun AccountInitial(name: String) {
    Box(Modifier.size(avatarSize).background(Shiori.colors.gray, CircleShape), contentAlignment = Alignment.Center) {
        Text(
            (name.firstOrNull { it != '@' } ?: '?').uppercase(),
            style = Shiori.type.title3.copy(fontWeight = FontWeight.SemiBold),
            color = Color.White,
        )
    }
}

/** The first name leads, the rest goes under it: "Marc" over "Dubois". An account's handle stays whole. */
private fun partsOf(person: KnownPerson): Pair<String, String?> {
    if (person.isAccount) return person.name to null
    val words = person.name.trim().split(Regex("\\s+"), limit = 2)
    return words[0] to words.getOrNull(1)
}

@Preview(showBackground = true)
@Composable
private fun PersonShortcutsPreview() = PreviewSurface {
    var named by remember { mutableStateOf<String?>("camille") }
    Column(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        PersonShortcuts(PeopleFixtures.people, named) { named = if (named == it.id) null else it.id }
        PersonShortcuts(listOf(KnownPerson("Maman", gave = 1)), null) {}
    }
}

package com.polyforms.boukin.features.news.components.organisms

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.authors.components.organisms.AuthorAvatar
import com.polyforms.boukin.features.news.NewsFixtures
import com.polyforms.boukin.features.news.PeopleToHeart
import com.polyforms.boukin.features.news.PersonToHeart
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.CoverBackdrop
import com.polyforms.boukin.shared.components.styles.IconGesture
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.glass
import com.polyforms.boukin.shared.components.styles.iconGesture
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.components.styles.refusalShake
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val portraitSize = 68.dp

/**
 * "Auteurs préférés" or "Narrateurs préférés" while none has a heart: under the section's title,
 * those the library holds the most books of, each with the heart that brings their releases here.
 * Several can be hearted in a row: the card stays until the next visit. The title leads nowhere,
 * the favourites it would open being empty.
 *
 * @param hearted who is hearted, by `PersonToHeart.id`.
 */
@Composable
fun MissingFavoriteShelf(
    title: String,
    offered: PeopleToHeart,
    hearted: Set<String>,
    modifier: Modifier = Modifier,
    onHeart: suspend (PersonToHeart, Boolean) -> Unit,
) {
    // Wider than the portraits, for the longest names; four and a bit fit a phone's width, so the
    // rail says it goes on.
    val columnWidth: Dp = if (LocalDensity.current.fontScale > 1.4f) 118.dp else 78.dp
    // Where the first portrait starts, under the first letter.
    val lead = (16.dp - (columnWidth - portraitSize) / 2).coerceAtLeast(0.dp)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        NewsShelfHeader(title)
        // Dark in both schemes: over a cover.
        DarkCards {
            Box(Modifier.padding(horizontal = 20.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp))) {
                CoverBackdrop(offered.coverURL, Modifier.matchParentSize(), ground = Color.Transparent)
                Column(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(
                        L("Liker pour voir leurs sorties"),
                        Modifier.padding(horizontal = 16.dp),
                        style = Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                        color = Color.White,
                    )
                    // A dozen at most, all laid out: the card is as tall as the longest name.
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = lead),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        offered.people.forEach { person ->
                            PersonHeartTile(person, person.id in hearted, Modifier.width(columnWidth)) { onHeart(person, it) }
                        }
                    }
                }
            }
        }
    }
}

/**
 * A round portrait, its heart on the edge, the name under it: one button, the heart alone being a
 * small target. It answers as `ActionToggle` does: the fill turns over at once while the heart
 * beats, and shakes back if the server refused.
 */
@Composable
private fun PersonHeartTile(person: PersonToHeart, isHearted: Boolean, modifier: Modifier, onHeart: suspend (Boolean) -> Unit) {
    // The state as last drawn, read once the call settled.
    val latest by rememberUpdatedState(isHearted)
    var turns by remember { mutableIntStateOf(0) }
    var refusals by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val first = remember { mutableStateOf(true) }
    LaunchedEffect(isHearted) {
        if (first.value) first.value = false
        else haptics.performHapticFeedback(if (isHearted) HapticFeedbackType.Confirm else HapticFeedbackType.ContextClick)
    }
    val given = animateFloatAsState(if (isHearted) 1f else 0f, label = "hearted")
    Column(
        modifier
            .plainClickable(onClickLabel = if (isHearted) L("Retirer des préférés") else L("Préféré")) {
                val wanted = !isHearted
                turns += 1
                val turn = turns
                scope.launch {
                    onHeart(wanted)
                    // A frame's wait lets the view take the settled state in first.
                    delay(50)
                    // Turned over again since, the state is that tap's to judge.
                    if (turn == turns && latest != wanted) refusals += 1
                }
            }
            .semantics {
                contentDescription = person.name
                selected = isHearted
            },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Box(Modifier.size(portraitSize)) {
            AuthorAvatar(
                person.initials,
                person.portraitURL,
                // A hairline lifting the portrait off the cover; a white ring once hearted.
                Modifier.drawWithContent {
                    drawContent()
                    val hairline = 1.dp.toPx()
                    drawCircle(Color.White.copy(alpha = 0.22f), size.minDimension / 2 - hairline / 2, style = Stroke(hairline))
                    val ring = 2.5.dp.toPx()
                    if (given.value > 0f) drawCircle(Color.White, size.minDimension / 2 + ring / 2, alpha = given.value, style = Stroke(ring))
                },
                size = portraitSize,
            )
            // Glass, then white once given; the size of a small round button at every text size, to
            // stay on the portrait's edge.
            Box(
                Modifier
                    .align(Alignment.BottomEnd)
                    .offset(5.dp, 4.dp)
                    .refusalShake(refusals)
                    .size(28.dp)
                    .glass(CircleShape, interactive = false)
                    .drawBehind { if (given.value > 0f) drawCircle(Color.White, alpha = given.value) },
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    Symbol(if (isHearted) "heart.fill" else "heart"),
                    null,
                    Modifier.size(14.dp).iconGesture(IconGesture.BEAT, turns),
                    tint = if (isHearted) Color.Black else Color.White,
                )
            }
        }
        // In full, on as many lines as it takes.
        Text(
            person.name,
            style = Boukin.type.caption.copy(fontWeight = FontWeight.SemiBold),
            color = Color.White,
            textAlign = TextAlign.Center,
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun MissingFavoriteShelfPreview() = PreviewSurface(dark = true) {
    val offered = NewsFixtures.missingFavorites
    var hearted by remember { mutableStateOf(setOf(offered.narrators.people.first().id)) }
    val heart: suspend (PersonToHeart, Boolean) -> Unit = { person, on -> hearted = if (on) hearted + person.id else hearted - person.id }
    Column(Modifier.padding(vertical = 20.dp), verticalArrangement = Arrangement.spacedBy(30.dp)) {
        MissingFavoriteShelf(L("Auteurs préférés"), offered.authors, hearted, onHeart = heart)
        MissingFavoriteShelf(L("Narrateurs préférés"), offered.narrators, hearted, onHeart = heart)
    }
}

package com.polyforms.boukin.features.home.components.organisms

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.R
import com.polyforms.boukin.features.import.ImportSource
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.ActionButton
import com.polyforms.boukin.shared.components.styles.ActionFill
import com.polyforms.boukin.shared.components.styles.ActionLabel
import com.polyforms.boukin.shared.components.styles.ActionSize
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinTheme

/** What the bars and the status bar take of the screen over the hero. */
private val UNDER_BARS = 120.dp

/**
 * The home screen before the first book, the reader's first look at the app: the promise, the two
 * scans that keep it — a whole shelf first, it fills the library in one photo, then a single book —
 * and the three libraries a reader can bring in at once. It fills the screen, over the page's
 * [HomeEmptyWall]; the shelves come with the first book.
 */
@Composable
fun HomeEmptyHero(onScan: () -> Unit, onScanShelf: () -> Unit, onConnect: (ImportSource) -> Unit, onGoodreads: () -> Unit) {
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { appeared = true }
    val shown by animateFloatAsState(if (appeared) 1f else 0f, tween(600, delayMillis = 100), label = "emptyHero")
    val screenHeight = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() }
    // Drawn dark in either appearance, as iOS forces `.colorScheme(.dark)` on it.
    BoukinTheme(dark = true) {
        Box(Modifier.fillMaxWidth().heightIn(min = screenHeight - UNDER_BARS)) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Spacer(Modifier.height(150.dp))
                Promise(onScan, onScanShelf, Modifier.graphicsLayer {
                    alpha = shown
                    translationY = (1 - shown) * 12.dp.toPx()
                })
                Imports(onConnect, onGoodreads, Modifier.padding(top = 30.dp).graphicsLayer {
                    alpha = shown
                    translationY = (1 - shown) * 20.dp.toPx()
                })
                Spacer(Modifier.height(96.dp))
            }
        }
    }
}

/** What the app does for the reader, and the two gestures that start it. */
@Composable
private fun Promise(onScan: () -> Unit, onScanShelf: () -> Unit, modifier: Modifier) {
    Column(modifier.padding(horizontal = 26.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            L("Ne ratez plus jamais le prochain tome"),
            style = Boukin.type.title.copy(fontWeight = FontWeight.ExtraBold),
            color = Color.White,
            textAlign = TextAlign.Center,
        )
        Text(
            L("Photographiez une étagère, ou un seul livre : Boukin suit vos séries et vous prévient dès que la suite sort."),
            style = Boukin.type.subheadline,
            color = Color.White.copy(alpha = 0.88f),
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 8.dp),
        )
        // The iOS frame is inside the button. Allow the label, icon and padding to grow together.
        Column(
            Modifier.padding(top = 20.dp).widthIn(min = 200.dp).width(IntrinsicSize.Max),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ActionButton(onScanShelf, Modifier.fillMaxWidth(), size = ActionSize.EXTRA_LARGE) {
                ActionLabel(L("Scanner une étagère"), "books.vertical.fill", ActionSize.LARGE.side)
            }
            ActionButton(onScan, Modifier.fillMaxWidth(), size = ActionSize.EXTRA_LARGE, fill = ActionFill.GLASS) {
                ActionLabel(L("Scanner un livre"), "camera.fill", ActionSize.LARGE.side)
            }
        }
    }
}

/** Audible, Kindle and Goodreads side by side, each under its own app icon. */
@Composable
private fun Imports(onConnect: (ImportSource) -> Unit, onGoodreads: () -> Unit, modifier: Modifier) {
    Column(modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(L("Ou importez tout d'un coup"), style = Boukin.type.title3.copy(fontWeight = FontWeight.Bold), color = Color.White)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            ImportCard(R.drawable.audible_app_icon, "Audible", L("Vos livres audio"), Modifier.weight(1f)) { onConnect(ImportSource.AUDIBLE) }
            ImportCard(R.drawable.kindle_app_icon, "Kindle", L("Vos ebooks"), Modifier.weight(1f)) { onConnect(ImportSource.KINDLE) }
            ImportCard(R.drawable.goodreads_app_icon, "Goodreads", L("Votre historique"), Modifier.weight(1f), onGoodreads)
        }
    }
}

/**
 * One library to bring in: its app icon, its name, what comes over, on a light pane over the
 * wall's colours — no live blur, the wall is blurred already.
 */
@Composable
private fun ImportCard(@DrawableRes icon: Int, title: String, line: String, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier
            .clip(shape)
            .background(Color.White.copy(alpha = 0.16f))
            .border(0.5.dp, Color.White.copy(alpha = 0.35f), shape)
            .clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = "$title, $line" }
            .padding(horizontal = 12.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Image(
            painterResource(icon),
            null,
            Modifier.padding(bottom = 8.dp).shadow(4.dp, RoundedCornerShape(9.dp)).size(40.dp).clip(RoundedCornerShape(9.dp)),
            contentScale = ContentScale.Fit,
        )
        Text(title, style = Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = Color.White)
        Text(line, style = Boukin.type.caption, color = Color.White.copy(alpha = 0.85f))
    }
}

@Preview(showBackground = true)
@Composable
private fun HomeEmptyHeroPreview() = PreviewSurface {
    Box {
        HomeEmptyWall()
        Column(Modifier.verticalScroll(rememberScrollState())) {
            HomeEmptyHero(onScan = {}, onScanShelf = {}, onConnect = {}, onGoodreads = {})
        }
    }
}

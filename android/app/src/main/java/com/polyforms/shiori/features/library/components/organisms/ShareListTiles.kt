package com.polyforms.shiori.features.library.components.organisms

import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.library.ShareList
import com.polyforms.shiori.features.library.ShareListSummary
import com.polyforms.shiori.features.library.SharedBook
import com.polyforms.shiori.features.library.caption
import com.polyforms.shiori.features.library.symbol
import com.polyforms.shiori.features.library.tag
import com.polyforms.shiori.features.library.title
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.SoftCoverWall
import com.polyforms.shiori.shared.SoftCoverWallImage
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable

/** "À partager": a thumbnail per list, the size of the covers above, each opening its message. */
@Composable
fun ShareListTiles(lists: List<ShareListSummary>, onOpen: (ShareList) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(13.dp)) {
        lists.forEach { summary ->
            ShareListTile(
                summary,
                Modifier
                    .testTag("share-${summary.list.tag}")
                    .plainClickable { onOpen(summary.list) }
                    .clearAndSetSemantics {
                        contentDescription = L("Partager : %@", summary.list.title)
                        role = Role.Button
                        onClick { onOpen(summary.list); true }
                    },
            )
        }
    }
}

/**
 * One list to share: its covers softened into a ground, its mark or its number over them, its name at
 * the foot as every cover's line. Its texts keep their size, as the frame does.
 */
@Composable
private fun ShareListTile(summary: ShareListSummary, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(8.dp)
    val density = LocalDensity.current
    val small = with(density) { 13.dp.toSp() }
    val label = TextStyle(color = Color.White, fontSize = small, fontWeight = FontWeight.SemiBold)
    Box(modifier.size(102.dp, 153.dp).clip(shape)) {
        SoftCoverWallImage(summary.coverURLs, SoftCoverWall.Style.THUMBNAIL, Modifier.matchParentSize())
        if (summary.list == ShareList.READ_LAST_YEAR) {
            val isLong = summary.count > 99
            val size = if (summary.count > 999) 36.dp else if (isLong) 46.dp else 56.dp
            val shadow = Shadow(Color.Black.copy(alpha = 0.45f), Offset(0f, with(density) { 1.dp.toPx() }), with(density) { 5.dp.toPx() })
            Column(Modifier.align(Alignment.TopCenter).padding(top = if (isLong) 47.dp else 42.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Box(Modifier.height(if (isLong) 48.dp else 58.dp), contentAlignment = Alignment.Center) {
                    Text(
                        summary.count.toString(),
                        style = TextStyle(
                            color = Color.White,
                            fontSize = with(density) { size.toSp() },
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = with(density) { -(size / 20).toSp() },
                            shadow = shadow,
                        ),
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                Text(if (summary.count == 1) L("livre lu") else L("livres lus"), style = label.copy(shadow = shadow), maxLines = 1)
            }
        } else {
            Icon(Symbol(summary.list.symbol), null, Modifier.align(Alignment.TopCenter).padding(top = 52.dp).size(46.dp), tint = Color.White.copy(alpha = 0.88f))
        }
        Icon(Symbol("square.and.arrow.up"), null, Modifier.align(Alignment.TopEnd).padding(8.dp).size(17.dp), tint = Color.White)
        Text(
            summary.list.caption,
            Modifier.align(Alignment.BottomCenter).padding(start = 4.dp, end = 4.dp, bottom = 8.dp),
            style = label.copy(shadow = Shadow(Color.Black.copy(alpha = 0.55f), blurRadius = with(density) { 2.5.dp.toPx() })),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Box(Modifier.matchParentSize().border(1.dp, Color.White.copy(alpha = 0.22f), shape))
    }
}

@Preview(showBackground = true)
@Composable
private fun ShareListTilesPreview() = PreviewSurface {
    val covers = (DebugFixtures.toRead + DebugFixtures.reading).map { SharedBook(it.coverURL) }
    ShareListTiles(
        listOf(
            ShareListSummary(ShareList.WISHLIST, 6, covers),
            ShareListSummary(ShareList.LOVED, 12, covers.reversed()),
            ShareListSummary(ShareList.READ_LAST_YEAR, 236, covers),
        ),
    ) {}
}

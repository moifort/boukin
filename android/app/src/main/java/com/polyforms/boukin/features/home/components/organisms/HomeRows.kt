package com.polyforms.boukin.features.home.components.organisms

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyHorizontalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.friends.components.organisms.FriendCoverTag
import com.polyforms.boukin.features.home.Dashboard
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.CoverEffect
import com.polyforms.boukin.shared.CoverEffectImage
import com.polyforms.boukin.shared.CoverImage
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReleaseDateText
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.book.WishContextMenuBox
import com.polyforms.boukin.shared.components.atoms.OutlinedTag
import com.polyforms.boukin.shared.components.molecules.ReleaseDateBadge
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.polyforms.boukin.shared.book.BookQuickAction
import com.polyforms.boukin.shared.book.PosterCover
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.book.BookContextMenuBox
import com.polyforms.boukin.shared.components.atoms.CoverTags
import com.polyforms.boukin.shared.components.atoms.SizedForCover
import com.polyforms.boukin.shared.components.atoms.ProgressBar
import com.polyforms.boukin.shared.components.organisms.BookCover
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.glass
import com.polyforms.boukin.shared.components.styles.plainClickable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/**
 * One poster of a row: a book, its label, and where tapping it leads when not to the book.
 *
 * `open` comes last so that a trailing lambda, `PosterRowItem(book, caption) { … }`, is what the
 * tap runs: placed before `dropWished`, the lambda became the long press's "Retirer" and the tap
 * fell through to the row's own `onOpen`, which those rows leave empty.
 */
data class PosterRowItem(
    val book: Book,
    val label: PosterLabel,
    /** "Retirer" on the long press, for a cover of the wishlist: what takes it off the list, when it is not the row's own. */
    val dropWished: (() -> Unit)? = null,
    /** Who recommended it, in a pill across the top: a friend's first name, an account's handle. */
    val tag: String? = null,
    /** What they wear in that pill. */
    val tagAvatar: AccountAvatar = AccountAvatar.Initials,
    val open: (() -> Unit)? = null,
) {
    constructor(book: Book, caption: String, dropWished: (() -> Unit)? = null, open: (() -> Unit)? = null) : this(book, PosterLabel(caption), dropWished, open = open)

    val id: String get() = book.id
    val caption: String get() = label.caption

    /** What a tap on the poster runs: its own `open`, else the row's `onOpen` with its book. */
    fun tap(onOpen: (Book) -> Unit) = open?.invoke() ?: onOpen(book)
}

/** Posters in a horizontal row, or a grid of rows scrolling sideways; a long press opens the menu. */
@Composable
fun PosterRow(
    items: List<PosterRowItem>,
    modifier: Modifier = Modifier,
    coverWidth: Dp = 102.dp,
    rows: Int = 1,
    inset: Dp = 20.dp,
    onMenu: ((Book, BookQuickAction) -> Unit)? = null,
    /** The long press on a cover of the wishlist: "Retirer" alone. */
    onDropWished: ((Book) -> Unit)? = null,
    onOpen: (Book) -> Unit,
) {
    @Composable
    fun Poster(item: PosterRowItem) {
        val open = { item.tap(onOpen) }
        val drop = item.dropWished ?: onDropWished?.let { drop -> { drop(item.book) } }
        val description = listOfNotNull(item.book.title, item.label.spokenState, item.caption, item.label.cornerTag, item.label.releaseDate?.let(ReleaseDateText::phrase), item.tag).filter { it.isNotBlank() }.joinToString(", ")

        @Composable
        fun Cover() {
            Box {
                PosterCover(item.book, item.label, width = coverWidth, clearsTopPill = item.tag != null)
                if (item.tag != null) FriendCoverTag(item.tag, item.tagAvatar, Modifier.padding(6.dp).widthIn(max = coverWidth - 12.dp))
            }
        }
        if (drop != null) {
            WishContextMenuBox(open, drop, Modifier.semantics(mergeDescendants = true) { contentDescription = description }) {
                Cover()
            }
        } else {
            BookContextMenuBox(
                item.book,
                onOpen = open,
                onAction = onMenu?.let { menu -> { action: BookQuickAction -> menu(item.book, action) } },
                modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = description },
            ) {
                Cover()
            }
        }
    }
    if (rows > 1) {
        val height = coverWidth * 1.5f
        LazyHorizontalGrid(
            rows = GridCells.Fixed(rows),
            modifier = modifier.height(height * rows + 13.dp * (rows - 1)),
            contentPadding = PaddingValues(horizontal = inset),
            horizontalArrangement = Arrangement.spacedBy(13.dp),
            verticalArrangement = Arrangement.spacedBy(13.dp),
        ) {
            items(items, key = { it.id }) { Poster(it) }
        }
    } else {
        LazyRow(
            modifier,
            contentPadding = PaddingValues(horizontal = inset),
            horizontalArrangement = Arrangement.spacedBy(13.dp),
            verticalAlignment = Alignment.Top,
        ) {
            items(items, key = { it.id }) { Poster(it) }
        }
    }
}

/** One cover of a [CoverRow], with its caption and an optional tint for it. */
data class CoverRowItem(val book: Book, val caption: String, val captionTint: Color? = null) {
    val id: String get() = book.id
}

/** Small covers with a title and a caption under each, in a horizontal row. */
@Composable
fun CoverRow(items: List<CoverRowItem>, modifier: Modifier = Modifier, coverWidth: Dp = 76.dp, inset: Dp = 20.dp, onOpen: (Book) -> Unit) {
    val colors = Boukin.colors
    LazyRow(
        modifier,
        contentPadding = PaddingValues(horizontal = inset),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.Top,
    ) {
        items(items, key = { it.id }) { item ->
            Column(Modifier.plainClickable { onOpen(item.book) }, verticalArrangement = Arrangement.spacedBy(5.dp)) {
                BookCover(item.book, coverWidth)
                Column(Modifier.width(coverWidth), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(
                        item.book.title,
                        style = Boukin.type.caption.copy(fontWeight = FontWeight.Medium),
                        color = colors.label,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        item.caption,
                        style = Boukin.type.caption2,
                        color = item.captionTint ?: colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
/** A saga as a card: its cover melted into a blur, its name and how far the reader got. */
@Composable
fun SeriesShowCard(
    series: Dashboard.SeriesProgress,
    modifier: Modifier = Modifier,
    tag: String? = null,
    isCompact: Boolean = false,
    /** A line under the name where no progress is known: the wishlist's "2 envies". */
    note: String? = null,
    isSetAside: Boolean = false,
    /**
     * The volume's day, `YYYY-MM-DD` or looser: a calendar leaf in the top corner, and over the
     * name "Audio" and how long is left when it is ahead; the tag then names the volume alone.
     */
    releaseDate: String? = null,
    onLongPress: (() -> Unit)? = null,
    onOpen: () -> Unit,
) {
    val shape = RoundedCornerShape(18.dp)
    // Over the name, on one line from the left: "Audio" first for a saga heard, how long is left
    // before a volume ahead — a volume out says nothing of how long ago —, then a language other
    // than the phone's.
    val footTags = buildList {
        if (releaseDate == null) return@buildList
        if (series.isAudio) add(L("Audio"))
        ReleaseDateText.countdown(releaseDate)?.let(::add)
        series.language?.takeIf { it.isForeign }?.let { add(it.code) }
    }
    Box(
        modifier
            .heightIn(min = if (isCompact) 128.dp else 176.dp)
            .clip(shape)
            .border(1.dp, Color.White.copy(alpha = 0.22f), shape)
            .combinedClickable(interactionSource = null, indication = null, onLongClick = onLongPress, onClick = onOpen),
    ) {
        Box(Modifier.matchParentSize().graphicsLayer { alpha = if (isSetAside) 0.55f else 1f }) {
            Box(Modifier.fillMaxSize().background(Color(0xFF262626)))
            series.coverURL?.let { url ->
                CoverImage(url, Modifier.fillMaxSize())
                CoverEffectImage(
                    url,
                    CoverEffect.Melt(blur = if (isCompact) 16 else 20, fadeStart = 0.3, fadeEnd = 0.8, dimming = 0.0),
                    Modifier.fillMaxSize(),
                )
            }
            Box(
                Modifier.fillMaxSize().background(
                    Brush.verticalGradient(
                        *(0..10).map { step ->
                            val t = step / 10f
                            (0.4f + 0.6f * t) to Color.Black.copy(alpha = 0.3f * t * t * (3 - 2 * t))
                        }.toTypedArray(),
                    ),
                ),
            )
            if (isSetAside) Box(Modifier.fillMaxSize().background(Color.Gray.copy(alpha = 0.3f)))
        }
        Column(
            Modifier.matchParentSize().padding(if (isCompact) 10.dp else 12.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.Bottom),
        ) {
            if (footTags.isNotEmpty()) {
                Row(Modifier.padding(bottom = 3.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    footTags.forEach { OutlinedTag(it) }
                }
            }
            Text(
                series.name,
                style = if (isCompact) Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold) else Boukin.type.headline,
                color = Color.White,
                maxLines = if (isCompact) 2 else 1,
                overflow = TextOverflow.Ellipsis,
            )
            // No count where it is not known: a followed series seen from Actualité.
            if (series.totalCount <= 0 && note != null) {
                Text(note, style = Boukin.type.caption.copy(fontWeight = FontWeight.Medium), color = Color.White.copy(alpha = 0.85f), maxLines = 1)
            }
            if (series.totalCount > 0) Row(horizontalArrangement = Arrangement.spacedBy(if (isCompact) 6.dp else 8.dp), verticalAlignment = Alignment.CenterVertically) {
                val fraction = if (series.totalCount > 0) minOf(series.readCount, series.totalCount).toDouble() / series.totalCount else 0.0
                ProgressBar(fraction, if (isCompact) 24.dp else 40.dp)
                Text(
                    if (series.isAudio) {
                        L("%lld sur %lld écoutés", series.readCount, series.totalCount)
                    } else {
                        L("%lld sur %lld lus", series.readCount, series.totalCount)
                    },
                    style = if (isCompact) Boukin.type.caption2 else Boukin.type.caption,
                    color = Color.White.copy(alpha = 0.8f),
                    maxLines = 1,
                )
            }
        }
        if (tag != null) {
            Text(
                tag,
                style = Boukin.type.caption2.copy(fontWeight = FontWeight.Bold),
                color = Color.White,
                modifier = Modifier.align(Alignment.TopStart).padding(8.dp).glass(interactive = false).padding(horizontal = 8.dp, vertical = 4.dp),
            )
        }
        if (releaseDate != null) {
            Box(Modifier.align(Alignment.TopEnd).padding(8.dp)) { ReleaseDateBadge(releaseDate, onGlass = true, isOnCover = true) }
        } else {
            Box(Modifier.align(Alignment.TopEnd).padding(10.dp)) { SizedForCover { CoverTags(series.language, series.isAudio) } }
        }
    }
}

/** A spacer the width of a row's inset, for rows that scroll edge to edge. */
@Composable
fun RowInset(width: Dp = 20.dp) = Spacer(Modifier.size(width, 0.dp))

@Preview(showBackground = true)
@Composable
private fun HomeRowsPreview() = PreviewSurface {
    Column(Modifier.padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        PosterRow(
            DebugFixtures.reading.map {
                PosterRowItem(it, com.polyforms.boukin.shared.book.PosterLabel.of(it, com.polyforms.boukin.shared.book.PosterLabel.Context.RECENT))
            },
            onOpen = {},
        )
        CoverRow(DebugFixtures.toRead.map { CoverRowItem(it, it.authorLine) }, onOpen = {})
        SeriesShowCard(DebugFixtures.dashboard.series[0], Modifier.padding(horizontal = 16.dp)) {}
    }
}

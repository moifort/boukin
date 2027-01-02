package com.polyforms.boukin.shared.components.atoms

import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.ultraThinDark
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.foundation.layout.Column
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/** Binoculars beside a book followed for its release. */
@Composable
fun AwaitedMark() {
    Icon(Symbol("binoculars"), L("Suivi"), Modifier.size(16.dp), tint = Boukin.colors.secondaryLabel)
}

/**
 * Capitals in their own outline: "EN", "AUDIO". White on the glass of a cover; without glass they sit
 * under a title, on the page's wash, and take its ink. On one line, cut where the room runs out: a
 * publisher's name may be of any length.
 */
@Composable
fun OutlinedTag(
    text: String,
    isFrosted: Boolean = true,
    /** A symbol before the word, where the tag says what the reader decided: "Non partagé", "Guetté". */
    symbol: String? = null,
    /** A symbol after the word: the download arrow after "Téléchargé". */
    trailingSymbol: String? = null,
) {
    val shape = RoundedCornerShape(3.dp)
    val ink = if (isFrosted) Color.White else Boukin.colors.label
    val color = ink.copy(alpha = 0.9f)
    Row(
        Modifier
            .then(if (isFrosted) Modifier.ultraThinDark(shape) else Modifier)
            .border(1.dp, ink.copy(alpha = 0.75f), shape)
            .padding(horizontal = 4.dp, vertical = 1.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (symbol != null) Icon(Symbol(symbol), null, Modifier.size(9.dp), tint = color)
        Text(text.uppercase(), style = Boukin.type.caption2.copy(fontWeight = FontWeight.Bold), color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (trailingSymbol != null) Icon(Symbol(trailingSymbol), null, Modifier.size(9.dp), tint = color)
    }
}

/** A tag's height on a cover, once its size is held there. */
val COVER_TAG_HEIGHT = 16.dp

/**
 * Holds a corner's tags, or a poster's line, at their standard size: a cover does not grow with the
 * reader's text, and they would run past its edge or over its title.
 */
@Composable
fun SizedForCover(content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(
        LocalDensity provides Density(density.density, minOf(density.fontScale, 1f)),
        content = content,
    )
}

/**
 * A recording kept on the phone, as a symbol in the same outline, after its "Audio": the home's
 * card has no room for the word. As tall as "Audio" beside it, the arrow at a capital's height.
 */
@Composable
fun DownloadedTag() {
    val shape = RoundedCornerShape(3.dp)
    Box(
        Modifier
            .ultraThinDark(shape)
            .border(1.dp, Color.White.copy(alpha = 0.75f), shape)
            .padding(horizontal = 4.dp, vertical = 1.dp)
            .semantics { contentDescription = L("Téléchargé") },
        contentAlignment = Alignment.Center,
    ) {
        // A hidden letter sets the line, so the tag stands exactly as tall as "Audio".
        Text("A", style = Boukin.type.caption2.copy(fontWeight = FontWeight.Bold), color = Color.Transparent)
        Icon(Symbol("arrow.down"), null, Modifier.size(8.dp), tint = Color.White.copy(alpha = 0.9f))
    }
}

/** The tags a cover wears: a foreign language, a recording. Nothing for a book in the phone's. */
@Composable
fun CoverTags(language: BookLanguage?, isAudio: Boolean, isFrosted: Boolean = true) {
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (language != null && language.isForeign) OutlinedTag(language.code, isFrosted)
        if (isAudio) OutlinedTag(L("Audio"), isFrosted)
    }
}

@Composable
fun CoverTags(book: Book, isFrosted: Boolean = true) =
    CoverTags(book.language, book.format == BookFormat.AUDIOBOOK, isFrosted)

fun coverTagsAreEmpty(language: BookLanguage?, isAudio: Boolean): Boolean = !isAudio && language?.isForeign != true

/** "EN" in a grey lozenge beside a title. */
@Composable
fun LanguageTag(language: BookLanguage) {
    Text(
        language.code,
        style = Boukin.type.caption2.copy(fontWeight = FontWeight.SemiBold),
        color = Boukin.colors.secondaryLabel,
        modifier = Modifier
            .background(Boukin.colors.fill, RoundedCornerShape(4.dp))
            .padding(horizontal = 4.dp, vertical = 1.dp),
    )
}

/** A white bar on a cover, how far the reader got. */
@Composable
fun ProgressBar(fraction: Double, width: Dp = 40.dp) {
    Box(Modifier.size(width, 4.dp).background(Boukin.colors.label.copy(alpha = 0.3f), CircleShape)) {
        Box(
            Modifier.size(width * fraction.coerceIn(0.0, 1.0).toFloat(), 4.dp).background(Boukin.colors.label.copy(alpha = 1f), CircleShape),
        )
    }
}

val ReadingStatus.tint: Color
    @Composable get() = when (this) {
        ReadingStatus.TO_READ -> Boukin.colors.orange
        ReadingStatus.READING -> Boukin.colors.blue
        ReadingStatus.READ -> Boukin.colors.green
        ReadingStatus.DROPPED -> Boukin.colors.red
    }

/** The reading status as a small disc beside a row's text. Never on a cover, which wears no icon. */
@Composable
fun ReadingStatusBadge(status: ReadingStatus) {
    Box(
        Modifier
            .size(18.dp)
            .background(Boukin.colors.label, CircleShape)
            .border(1.5.dp, Boukin.colors.secondaryGroupedBackground, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(Symbol(status.symbol), null, Modifier.size(9.dp), tint = Boukin.colors.background)
    }
}

/** A tinted capsule under a row: a genre, a volume. */
@Composable
fun RowChip(text: String, tint: Color, symbol: String? = null) {
    Row(
        Modifier.background(tint.copy(alpha = 0.15f), CircleShape).padding(horizontal = 6.dp, vertical = 1.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (symbol != null) Icon(Symbol(symbol), null, Modifier.size(11.dp), tint = tint)
        Text(text, style = Boukin.type.caption, color = tint)
    }
}

/** A saga's name, with headphones when it is heard. */
@Composable
fun SagaName(name: String, isAudio: Boolean, style: androidx.compose.ui.text.TextStyle = Boukin.type.body) {
    Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(name, style = style, color = Boukin.colors.label)
        if (isAudio) {
            Icon(Symbol("headphones"), L("Livre audio"), Modifier.size(14.dp), tint = Boukin.colors.secondaryLabel)
        }
    }
}

/** A shelf filter's label: an icon and a word. */
@Composable
fun ShelfFilterLabel(symbol: String, title: String) {
    Row(
        Modifier.padding(horizontal = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Symbol(symbol), null, Modifier.size(16.dp))
        Text(title, style = Boukin.type.subheadline.copy(fontWeight = FontWeight.Medium))
    }
}

@Preview(showBackground = true)
@Composable
private fun TagsPreview() = PreviewSurface {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            AwaitedMark()
            OutlinedTag("EN")
            OutlinedTag(L("Guetté"), symbol = "binoculars.fill")
            DownloadedTag()
            Box(Modifier.widthIn(max = 80.dp)) { OutlinedTag("Au diable vauvert") }
            LanguageTag(com.polyforms.boukin.shared.BookLanguage.EN)
        }
        CoverTags(DebugFixtures.reading[1])
        ProgressBar(0.4)
        ReadingStatusBadge(com.polyforms.boukin.shared.ReadingStatus.READING)
        RowChip("Fantasy", Boukin.colors.purple, symbol = "sparkles")
        SagaName("Les Cantos d'Hypérion", isAudio = true)
        ShelfFilterLabel("books.vertical", "Livres")
    }
}

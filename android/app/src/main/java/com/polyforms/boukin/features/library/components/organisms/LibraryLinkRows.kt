package com.polyforms.boukin.features.library.components.organisms

import com.polyforms.boukin.features.library.BookShelf
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.BoukinDivider
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

enum class LibraryLink { BOOKS, SERIES, AUTHORS, NARRATORS, INFLUENCERS, PILE, WISHLIST }

/** The Library's ways in: every book, the sagas, the authors, the narrators, the influencers, the pile, the wishlist. */
@Composable
fun LibraryLinkRows(
    showsSeries: Boolean,
    showsAuthors: Boolean,
    showsNarrators: Boolean,
    /** Offered from the first account the reader scanned a post of. */
    showsInfluencers: Boolean = false,
    showsPile: Boolean = true,
    onOpen: (LibraryLink) -> Unit,
) {
    Column(Modifier.padding(horizontal = 20.dp)) {
        LibraryLinkRow("book.pages", L("Livres")) { onOpen(LibraryLink.BOOKS) }
        if (showsSeries) LibraryLinkRow("square.stack", L("Séries")) { onOpen(LibraryLink.SERIES) }
        if (showsAuthors) LibraryLinkRow("author", L("Auteurs")) { onOpen(LibraryLink.AUTHORS) }
        if (showsNarrators) LibraryLinkRow("music.mic", L("Narrateurs")) { onOpen(LibraryLink.NARRATORS) }
        if (showsInfluencers) LibraryLinkRow("megaphone", L("Influenceurs")) { onOpen(LibraryLink.INFLUENCERS) }
        if (showsPile) LibraryLinkRow("books.vertical", BookShelf.TO_READ.title) { onOpen(LibraryLink.PILE) }
        // Always offered: an empty wishlist says how to fill it.
        LibraryLinkRow("bookmark", L("Liste d'envies")) { onOpen(LibraryLink.WISHLIST) }
    }
}

/** One of the library's rows: the symbol, the title, the chevron, the hairline. The Amis tab draws its own with it. */
@Composable
fun LibraryLinkRow(symbol: String, title: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val colors = Boukin.colors
    Box(modifier.fillMaxWidth().height(52.dp).plainClickable(onClick = onClick)) {
        Row(Modifier.fillMaxWidth().align(Alignment.CenterStart), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Box(Modifier.width(28.dp), contentAlignment = Alignment.Center) { Icon(Symbol(symbol), null, Modifier.size(22.dp), tint = colors.label) }
            Text(title, style = Boukin.type.title3, color = colors.label, modifier = Modifier.weight(1f))
            Icon(Symbol("chevron.right"), null, Modifier.size(16.dp), tint = colors.tertiaryLabel)
            Spacer(Modifier.width(0.dp))
        }
        BoukinDivider(Modifier.align(Alignment.BottomStart).padding(start = 44.dp))
    }
}

@Preview(showBackground = true)
@Composable
private fun LibraryLinkRowsPreview() = PreviewSurface {
    LibraryLinkRows(showsSeries = true, showsAuthors = true, showsNarrators = true, showsInfluencers = true) {}
}

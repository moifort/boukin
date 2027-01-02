package com.polyforms.boukin.features.news.components.pages

import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.features.news.recording
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.discover.components.pages.UnownedBookAddition
import com.polyforms.boukin.features.discover.components.pages.UnownedBookPage
import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.features.friends.CopiedStatus
import com.polyforms.boukin.features.news.NarratorNews
import com.polyforms.boukin.features.news.NewsCard
import com.polyforms.boukin.features.news.NewsFixtures
import com.polyforms.boukin.features.news.NewsWishes
import com.polyforms.boukin.features.news.ReleasedItem
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.features.discover.ReleaseFormat
import java.time.LocalDate

/**
 * A recording a hearted narrator lent their voice to, opened from its card: drawn as every book
 * the reader does not hold ([UnownedBookPage]), who reads it in the hero, and "+ Ajouter" with the
 * card's own choices — the pile, the books read, the wish list — its capsule saying what was made
 * of it, a second tap undoing it.
 */
@Composable
fun NarratedRecordingPage(
    card: NewsCard,
    news: NarratorNews,
    isWished: Boolean = false,
    wishes: NewsWishes = NewsWishes(),
    /** The recording as drawn, its narrator named in the hero and the cover picked on this page. */
    book: Book = news.recording(),
    onEditionCover: (String) -> Unit = {},
    onAction: suspend (NewsAction) -> Unit,
) {
    UnownedBookPage(
        book = book,
        onEditionCover = onEditionCover,
        releaseDate = news.date,
        store = news.storeURL?.let { UnownedBookStore(it, UnownedBookStore.Seller.Audible) },
        isAlerted = false,
        isOut = true,
        isAdded = false,
        additions = listOf(UnownedBookAddition.PILE, UnownedBookAddition.READ),
        onAddInFormat = { addition, format, hidden ->
            if (addition == UnownedBookAddition.WISHLIST) {
                onAction(NewsAction.Wish(card, if (format == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK))
            } else onAction(NewsAction.Add(card, if (addition == UnownedBookAddition.READ) CopiedStatus.READ else CopiedStatus.TO_READ, format, hidden))
        },
        isWished = isWished,
        onToggleWish = { onAction(if (isWished) NewsAction.Unwish(card) else NewsAction.Wish(card, ReleaseFormat.AUDIOBOOK)) },
        taken = wishes.state(card, isWished),
        onUndo = { onAction(NewsAction.Undo(card, isWished)) },
    )
}

@Preview(showBackground = true)
@Composable
private fun NarratedRecordingPagePreview() = PreviewSurface {
    val news = NewsFixtures.narrator
    NarratedRecordingPage(NewsCard.Released(ReleasedItem.Narrator(news, LocalDate.now())), news) {}
}

package com.polyforms.shiori.features.news

import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.book.OpensBookPeople
import com.polyforms.shiori.features.book.PutsAway
import com.polyforms.shiori.features.news.components.pages.NarratedRecordingPage
import com.polyforms.shiori.features.news.components.pages.NewsAction
import com.polyforms.shiori.shared.Book

/** A narrator's recording on its page, connected: its choices are the card's, carried out by Actu. */
@Composable
fun NarratedRecordingScreen(
    card: NewsCard,
    news: NarratorNews,
    /** Read as the page draws: put away, it still follows what is wished. */
    wishes: () -> NewsWishes,
    /** The cover picked here, drawn at once; kept when the page is put away. */
    drawnCover: MutableState<String?> = remember(card.key) { mutableStateOf(null) },
    onAction: suspend (NewsAction) -> Unit,
) {
    var cover by drawnCover
    val book = news.recording(cover)
    OpensBookPeople {
    PutsAway("recording-${card.key}", book, page = { NarratedRecordingScreen(card, news, wishes, drawnCover, onAction) }) {
        NarratedRecordingPage(card, news, card.key in wishes(), wishes(), book, onEditionCover = { cover = it }, onAction = onAction)
    }
    }
}

/** The recording, whoever reads it named in the hero. */
internal fun NarratorNews.recording(drawnCover: String? = null): Book =
    cover.copy(coverURL = drawnCover ?: cover.coverURL)

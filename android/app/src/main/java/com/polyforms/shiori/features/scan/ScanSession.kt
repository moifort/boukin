package com.polyforms.shiori.features.scan

import com.polyforms.shiori.shared.BookFormat
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.book.SeriesPlacement
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookOrigin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

/**
 * What the reader corrected on a review, and where they had scrolled it: kept apart from the page,
 * which is gone while the review is put away.
 */
@Stable
class ScanReviewEdits(draft: BookDraft) {
    var draft by mutableStateOf(draft)
    var renamedSeries by mutableStateOf<SeriesPlacement?>(null)

    /** True once the reader changes the scanned title or author, so the previous book's rating is not shown under the new identity. */
    var ratingCleared by mutableStateOf(false)

    /** Written as the page scrolls and read only as it opens. */
    var scrollOffset = 0
}

/** The draft as the book's page would draw it once saved. */
val BookDraft.asReviewedBook: Book
    get() = Book(
        id = "review",
        title = title,
        authors = authors,
        format = format,
        media = if (format == BookFormat.AUDIOBOOK) emptyList() else media,
        publisher = publisher,
        firstPublishedIn = firstPublishedIn,
        synopsis = synopsis,
        genre = genre,
        subgenres = subgenres,
        pageCount = pageCount,
        isbn13 = isbn13,
        language = language,
        series = series,
        coverURL = coverURL,
        status = status,
        communityRating = communityRating,
    )

/**
 * One pass through the scan, from the camera to the book added or left. It outlives its screen: put
 * away as a floating cover, the review is taken up again exactly as it was. In memory only, the
 * photo and the proposal with it.
 */
@Stable
class ScanSession(val start: ScanStart, origin: BookOrigin.Kind? = null, val client: ScanClient = ScanClient.live) {
    val id: String = UUID.randomUUID().toString()
    val viewModel = ScanViewModel(client, origin ?: start.origin, start.opensCamera)

    /** A volume of the scanned book's saga the reader lacks, opened from the row. */
    var openLacking by mutableStateOf<ScanVolumeSession?>(null)

    /** A book of this scan is on its way in, the scanned one or a volume of its saga: the floating cover then says so. */
    var isSaving by mutableStateOf(false)

    /** The review waits as a floating cover: a refusal met meanwhile is kept for the reader's return. */
    var isPutAway by mutableStateOf(false)

    /** When it last came to the front, which orders the floating covers. */
    var frontedAt: Instant by mutableStateOf(Instant.now())

    /** Set as the pass begins, so taking it up again analyses nothing twice. */
    var hasBegun = false
    private var edits: ScanReviewEdits? = null
    private val scope: CoroutineScope by lazy { MainScope() }

    /** Whether there is a book to put away: before the review, closing the scan ends it. */
    val isReviewing: Boolean get() = viewModel.step == ScanViewModel.Step.REVIEW && viewModel.draft != null

    /** The addition was refused while the review was away. */
    val hasFailed: Boolean get() = viewModel.error != null

    /** The corrections of the review of `draft`, the same ones each time. */
    fun edits(of: BookDraft): ScanReviewEdits = edits ?: ScanReviewEdits(of).also { edits = it }

    /** The book as its floating cover draws it: as corrected. */
    val cover: Book? get() = viewModel.draft?.let { edits(it).draft.asReviewedBook }

    /** Carries out an addition the reader may walk away from: the page gone meanwhile stops waiting, not the work. */
    suspend fun carryOut(work: suspend () -> Unit) = scope.launch { work() }.join()
}

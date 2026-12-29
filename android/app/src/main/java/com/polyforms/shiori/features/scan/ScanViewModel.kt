package com.polyforms.shiori.features.scan

import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.CommunityRating
import com.polyforms.shiori.features.wishlist.WishlistEntry
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.features.influencers.SocialPlatform
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.book.BookCorrection
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.book.BookVocabulary
import com.polyforms.shiori.features.book.Change
import com.polyforms.shiori.features.book.SeriesPlacement
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.shared.AnalyticsEvent
import com.polyforms.shiori.shared.ApiError
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.BookLanguage
import com.polyforms.shiori.shared.BookOrigin
import com.polyforms.shiori.shared.SeriesStripItem
import com.polyforms.shiori.shared.listsLackingVolume
import com.polyforms.shiori.features.series.SeriesProposal
import com.polyforms.shiori.shared.reportError
import com.polyforms.shiori.shared.isCancellation
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import com.polyforms.shiori.shared.track

/** A scan: the photo or text, the AI's reading, the review, the book added. */
class ScanViewModel(
    private val client: ScanClient,
    /** How a book saved here reached the library: a scan, a typed title, a share. The camera taken up after a share makes it a scan. */
    private var origin: BookOrigin.Kind = BookOrigin.Kind.SCAN,
    /**
     * False for a page or a photo shared, a photo picked and a title typed: there is already
     * something to analyse, so the first frame is the analysis. A viewfinder drawn before it, even
     * for an instant, starts the camera nobody asked for.
     */
    opensCamera: Boolean = true,
    /** Where the review's own loads run: they outlive the page, put away meanwhile. */
    private val scope: CoroutineScope? = null,
) {
    enum class Step { CAMERA, ANALYZING, REVIEW, NO_RESULT, FAILED }

    /** Where the pass begins, and what stays drawn behind the paywall. */
    private var firstStep = if (opensCamera) Step.CAMERA else Step.ANALYZING

    var step by mutableStateOf(firstStep)
        private set
    var capturedCover by mutableStateOf<ByteArray?>(null)
        private set
    var draft by mutableStateOf<BookDraft?>(null)
        private set
    var ownedCopy by mutableStateOf<Book?>(null)
        private set
    var failure by mutableStateOf<String?>(null)
        private set
    var error by mutableStateOf<String?>(null)
    var paywallShown by mutableStateOf(false)
    var isSaving by mutableStateOf(false)
        private set
    var awaitable by mutableStateOf<List<ReleaseFormat>>(emptyList())
        private set

    /** The formats the book under review may be wished for in, and so taken in from its "+": the book, and its recording once the server found it. */
    var wishable by mutableStateOf<List<ReleaseFormat>>(emptyList())
        private set

    /** The reader's wish for it and its editions awaited: a card each. The reader can wish again. */
    var wanted by mutableStateOf<List<WishlistEntry>>(emptyList())
        private set

    /** What the public thinks of it, which comes after the review opened. */
    var communityRating by mutableStateOf<CommunityRating?>(null)
        private set

    /** The scanned book's saga, every volume of it, as its page will list them. */
    var sagaVolumes by mutableStateOf<List<SeriesStripItem>>(emptyList())
        private set
    /** Whether the saga's catalogue is being built, the first time anyone opens it: "Ajouter la série" waits on it, a few seconds. */
    var isCataloguingSaga by mutableStateOf(false)
        private set
    private var typedTitle: String? = null
    private var sharedLink: String? = null

    /** The language and format the review was last asked for. */
    private var loadedEdition: Pair<BookLanguage?, BookFormat>? = null
    private var loading: Job? = null
    private val reviewScope by lazy { scope ?: MainScope() }
    private var holdingsAsked = 0

    private suspend fun read(source: suspend () -> ScannedBook) {
        step = Step.ANALYZING
        track(AnalyticsEvent.ScanStarted)
        try {
            val scanned = source()
            if (!scanned.recognized || scanned.title.isNullOrEmpty()) {
                track(AnalyticsEvent.ScanNoResult)
                step = Step.NO_RESULT
                return
            }
            track(AnalyticsEvent.ScanSucceeded)
            draft = proposal(scanned)
            wanted = emptyList()
            ownedCopy = scanned.ownedCopy
            step = Step.REVIEW
        } catch (failed: ApiError) {
            if (failed.opensSubscription) {
                track(AnalyticsEvent.ScanBlockedByQuota)
                step = firstStep
                paywallShown = true
            } else {
                fail(failed)
            }
        } catch (failed: Exception) {
            // Closed meanwhile: nothing failed.
            if (isCancellation(failed)) throw failed
            fail(failed)
        }
    }

    /** The scan's draft, saying it was shared to the app when it was and no network was read off it. */
    private fun proposal(scanned: ScannedBook): BookDraft {
        val draft = scanned.asDraft
        return if (origin == BookOrigin.Kind.SHARE && draft.sharedOn == null) draft.copy(sharedOn = SocialPlatform.OTHER) else draft
    }

    private fun fail(failed: Exception) {
        track(AnalyticsEvent.ScanFailed)
        failure = reportError(failed)
        step = Step.FAILED
    }

    suspend fun capture(jpeg: ByteArray) {
        capturedCover = jpeg
        read { client.scan(jpeg) }
    }

    /**
     * The photo handed over is no image the phone can read: said as a cover nobody recognized,
     * rather than left on an analysis that never ends.
     */
    fun photoIsUnreadable() {
        step = Step.NO_RESULT
    }

    suspend fun lookUp(link: String) {
        capturedCover = null
        typedTitle = null
        sharedLink = link
        read { client.lookUpLink(link) }
    }

    suspend fun lookUpTitle(title: String) {
        capturedCover = null
        typedTitle = title
        read { client.lookUpTitle(title) }
    }

    suspend fun retry() {
        failure = null
        val jpeg = capturedCover
        val title = typedTitle
        val link = sharedLink
        when {
            jpeg != null -> capture(jpeg)
            title != null -> lookUpTitle(title)
            link != null -> lookUp(link)
            else -> step = Step.CAMERA
        }
    }

    suspend fun save(draft: BookDraft, placement: SeriesPlacement?): Book? {
        isSaving = true
        try {
            val added = draft.copy(origin = BookOrigin(origin))
            var book = client.add(if (placement != null) added.copy(series = null) else added)
            track(AnalyticsEvent.BookAdded(AnalyticsEvent.BookSource.SCAN))
            if (placement != null) {
                try {
                    book = client.update(book.id, BookCorrection(series = Change.Set(placement)))
                } catch (failed: Exception) {
                    reportError(failed)
                }
            }
            draft.recommendation?.let { recommendation ->
                try {
                    book = client.recommend(book.id, recommendation)
                } catch (failed: Exception) {
                    // The book is in: only who recommended it is missing, which its page records in one tap.
                    reportError(failed)
                }
            }
            if (draft.rating > 0 || draft.favorite) {
                try {
                    if (draft.rating > 0) book = client.rate(book.id, draft.rating)
                    if (draft.favorite) book = client.setFavorite(book.id, true)
                } catch (failed: Exception) {
                    reportError(failed)
                }
            }
            return book
        } catch (failed: Exception) {
            error = reportError(failed)
            return null
        } finally {
            isSaving = false
        }
    }

    /** Onto the wishlist: the wish as the server keeps it, null when it was refused. */
    suspend fun wish(draft: BookDraft): Wish? {
        isSaving = true
        return try {
            client.wish(draft)
        } catch (failed: Exception) {
            error = reportError(failed)
            null
        } finally {
            isSaving = false
        }
    }

    /**
     * Everything the review draws under the book, for its language and format. Taken up again on the
     * same ones, nothing is asked: the saga's catalogue is a paid call the first time. The work is the
     * review's own, so a page gone meanwhile stops waiting for it without stopping it.
     */
    suspend fun loadReview(language: BookLanguage?, format: BookFormat) {
        val edition = language to format
        if (edition != loadedEdition) {
            loadedEdition = edition
            loading?.cancel()
            loading = reviewScope.launch {
                launch { loadAwaitable(language, format) }
                launch { loadSagaVolumes(language) }
                launch { loadPublicRating(language, format) }
            }
        }
        loading?.join()
    }

    /**
     * Asked again whenever the language or the format is corrected. A failure leaves the offer out:
     * the book's page makes it once added.
     */
    suspend fun loadAwaitable(language: BookLanguage?, format: BookFormat) = coroutineScope {
        if (language == null) {
            awaitable = emptyList()
            wishable = emptyList()
            return@coroutineScope
        }
        launch { loadWishable(language, format) }
        try {
            awaitable = client.awaitableFormats(language, format)
        } catch (failed: Exception) {
            if (isCancellation(failed)) throw failed
            reportError(failed)
        }
    }

    /**
     * What the reader keeps of the book as they corrected it: asked again each time the review is
     * taken up. A failure says nothing and keeps what was known.
     */
    suspend fun loadHoldings(draft: BookDraft) {
        val author = draft.authors.firstOrNull()
        if (draft.title.isBlank() || author.isNullOrBlank()) return
        holdingsAsked += 1
        val asked = holdingsAsked
        val holdings = try {
            client.holdings(draft.title, author, draft.isbn13)
        } catch (failed: Exception) {
            if (isCancellation(failed)) throw failed
            reportError(failed)
            return
        }
        // Corrected again or retaken meanwhile: that answer is for another book.
        if (asked != holdingsAsked) return
        ownedCopy = holdings.ownedCopy
        wanted = holdings.wanted
    }

    /** The public's rating, looked up while the reader reviews the book. */
    suspend fun loadPublicRating(language: BookLanguage?, format: BookFormat) {
        val scanned = draft
        if (scanned == null || scanned.title.isBlank()) {
            communityRating = null
            return
        }
        val rating = try {
            client.publicRating(
                Book(
                    id = "review", title = scanned.title, authors = scanned.authors, format = format,
                    language = language ?: BookLanguage.FR, status = ReadingStatus.TO_READ,
                ),
            )
        } catch (failed: Exception) {
            if (isCancellation(failed)) throw failed
            // The review stays clean without it; the book's page asks later.
            return
        }
        if (draft?.title == scanned.title) communityRating = rating
    }

    /** Asked with the awaitable editions. A failure leaves the book alone. */
    private suspend fun loadWishable(language: BookLanguage, format: BookFormat) {
        val scanned = draft
        val author = scanned?.authors?.firstOrNull()
        if (scanned == null || scanned.title.isEmpty() || author == null) {
            wishable = emptyList()
            return
        }
        wishable = try {
            client.wishableFormats(scanned.title, author, language, format)
        } catch (failed: Exception) {
            if (isCancellation(failed)) throw failed
            reportError(failed)
            emptyList()
        }
    }

    /**
     * The saga's volumes in the edition reviewed: the same row a book's page draws. The stored
     * catalogue at once; when none lists a volume the reader lacks, the catalogue built next — a saga
     * nobody opened yet has none, and its row would be the scanned book alone, with nothing for
     * "Ajouter la série" to add. One grounded call, paid once for every reader of the edition, named
     * after the saga as the cover gave it.
     */
    suspend fun loadSagaVolumes(language: BookLanguage?) {
        val series = draft?.series
        if (series == null || series.id.isEmpty()) {
            sagaVolumes = emptyList()
            return
        }
        try {
            val stored = client.sagaVolumes(series.id, language)
            sagaVolumes = stored
            if (stored.listsLackingVolume) return
            val proposal = draft?.authors?.firstOrNull()?.let { SeriesProposal(series.name, it) }
            isCataloguingSaga = true
            val built = try {
                client.cataloguedSagaVolumes(series.id, language, proposal)
            } finally {
                isCataloguingSaga = false
            }
            // The reader may have renamed the saga or retaken the photo since.
            if (built.listsLackingVolume && draft?.series?.id == series.id) sagaVolumes = built
        } catch (failed: Exception) {
            if (failed is kotlinx.coroutines.CancellationException) throw failed
            reportError(failed)
        }
    }

    suspend fun vocabulary(): BookVocabulary? = runCatching { client.vocabulary() }.getOrNull()

    suspend fun subgenres(): List<String> = runCatching { client.subgenres() }.getOrDefault(emptyList())

    /** Reviews a volume of the saga opened from the row: no scan, the draft and the row given. */
    fun review(draft: BookDraft, sagaVolumes: List<SeriesStripItem>) {
        this.draft = draft
        wanted = emptyList()
        this.sagaVolumes = sagaVolumes
        step = Step.REVIEW
    }

    fun retake() {
        capturedCover = null
        typedTitle = null
        sharedLink = null
        failure = null
        draft = null
        ownedCopy = null
        wanted = emptyList()
        holdingsAsked += 1
        loadedEdition = null
        loading?.cancel()
        communityRating = null
        sagaVolumes = emptyList()
        origin = BookOrigin.Kind.SCAN
        firstStep = Step.CAMERA
        step = Step.CAMERA
    }
}

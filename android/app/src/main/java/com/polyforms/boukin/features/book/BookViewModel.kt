package com.polyforms.boukin.features.book

import com.polyforms.boukin.features.book.components.pages.BookCompletion
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.EditionOffer
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.shared.ApiError
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookGift
import com.polyforms.boukin.shared.BookRecommendation
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.listsLackingVolume
import com.polyforms.boukin.shared.SnapshotCache
import com.polyforms.boukin.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

/** The book page's state: the book, its saga row, its covers, what it offers to await. */
class BookViewModel(
    private val bookId: String,
    private val client: BookClient,
    private val scope: CoroutineScope,
    caching: Boolean = true,
    /** The book as the list that opened the page holds it: with no snapshot of an earlier visit, the page opens on it rather than on a loader. */
    seed: Book? = null,
    /** The book as a Home card holds it: its hero and nothing of what the reader set on it, so the heart waits for the record. */
    card: Book? = null,
) {
    @Serializable
    data class Snapshot(val book: Book, val sagaVolumes: List<SeriesStripItem>)

    private val cache = if (caching) SnapshotCache("book-$bookId", 1, Snapshot.serializer()) else null

    var book by mutableStateOf<Book?>(null)
        private set
    var isLoading by mutableStateOf(true)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var isSaving by mutableStateOf(false)
        private set
    /** Counts the writes the server refused after the page showed them: the hero shakes on each, back to what it showed before. */
    var refusals by mutableStateOf(0)
        private set
    var coverChoices by mutableStateOf<List<CoverChoice>?>(null)
        private set
    var coverChoicesFailed by mutableStateOf<String?>(null)
        private set
    var isDescribing by mutableStateOf(false)
        private set

    /**
     * The page opened on the row that was tapped — its cover, title, author and status — while the
     * rest of the record is on its way: what the row does not carry is drawn as placeholders, and
     * nothing that would write a partial record back is offered.
     */
    var isPartial by mutableStateOf(false)
        private set

    /** The page opened on a card that does not say whether the book is a favourite: until the record comes, the heart would be a guess. */
    var awaitsFavorite by mutableStateOf(false)
        private set

    /** The description was asked for and refused: the page stops announcing it, and the next opening asks again. */
    private var describeFailed by mutableStateOf(false)

    /** What of the book the page still waits for: the record behind the row it opened on, or the AI's description of a shelf book. */
    val completion: BookCompletion?
        get() = when {
            isPartial -> BookCompletion.LOADING
            isDescribing || (book?.awaitingDescription == true && !describeFailed) -> BookCompletion.DESCRIBING
            else -> null
        }
    var offer by mutableStateOf(EditionOffer())
        private set
    /** How many volumes of the saga the reader holds, as the row has them. */
    val ownedVolumeCount: Int get() = sagaVolumes.count { it is SeriesStripItem.Owned }
    /** The saga's catalogue is being built: the row says more volumes come. */
    var isCataloguingSaga by mutableStateOf(false)
        private set
    var sagaVolumes by mutableStateOf<List<SeriesStripItem>>(emptyList())
        private set
    var awaitFailed by mutableStateOf<String?>(null)

    /** What the reader's friends said of the story, and the day of the reader's own note, for the conversation at the foot of the page. */
    var friendOpinions by mutableStateOf(FriendOpinions())
        private set

    /** The friends' words on the story, after the book: the page draws without them, and a failure leaves the conversation as it was. */
    suspend fun loadFriendOpinions() {
        friendOpinions = runCatching { client.friendOpinions(bookId) }.getOrNull() ?: return
    }

    private val awaiting = mutableMapOf<ReleaseFormat, Deferred<AwaitedEdition?>>()

    init {
        val snapshot = cache?.read()
        when {
            snapshot != null -> {
                book = snapshot.book
                sagaVolumes = snapshot.sagaVolumes
            }
            seed != null && seed.id == bookId && seed.isWholeRow -> {
                book = seed
                isPartial = true
            }
            card != null && card.id == bookId && card.authors.isNotEmpty() -> {
                book = card
                isPartial = true
                awaitsFavorite = true
            }
        }
    }

    private fun keepSnapshot() {
        val cache = cache ?: return
        val book = book ?: return
        // A row's worth of a book is not what the page showed: never kept.
        if (isPartial) return
        val snapshot = Snapshot(book, sagaVolumes)
        scope.launch(Dispatchers.IO) { cache.write(snapshot) }
    }

    /** Sent to a friend from its page: the hero's paper plane fills. */
    var hasRecommended by mutableStateOf(false)

    private fun show(book: Book?) {
        this.book = book
        // Whatever the server answers is the whole record.
        isPartial = false
        awaitsFavorite = false
        keepSnapshot()
    }

    suspend fun load() {
        isLoading = true
        errorMessage = null
        try {
            val fetched = client.book(bookId)
            show(fetched)
            if (fetched == null) cache?.forget()
        } catch (error: Exception) {
            // Over a row's worth of the book the failure is said: half a page with nothing coming
            // would read as a book with no facts.
            if (book == null || isPartial) {
                if (isPartial) {
                    book = null
                    isPartial = false
                }
                errorMessage = reportError(error)
            } else {
                reportError(error)
            }
        }
        isLoading = false
    }

    suspend fun refresh() {
        try {
            show(client.book(bookId))
        } catch (error: Exception) {
            reportError(error)
        }
    }

    suspend fun loadSagaVolumes() {
        val series = book?.series
        if (series == null) {
            sagaVolumes = emptyList()
            return
        }
        val language = book?.language
        val volumes = runCatching { client.sagaVolumes(series.id, language) }.getOrNull() ?: return
        sagaVolumes = volumes
        keepSnapshot()
        // When the stored catalogue lists nothing the reader lacks, the catalogue built next, named
        // after this book: one grounded call for a saga nobody catalogued, paid once for every reader.
        if (volumes.listsLackingVolume) return
        isCataloguingSaga = true
        val built = runCatching { client.cataloguedSagaVolumes(series.id, language, null) }.getOrNull()
        isCataloguingSaga = false
        built ?: return
        if (!built.listsLackingVolume || book?.series?.id != series.id) return
        sagaVolumes = built
        keepSnapshot()
    }

    /** The saga's row read again after a change, off the stored catalogue alone: a change notice pays for no model call. A failure keeps the row. */
    suspend fun refreshSagaVolumes() {
        val series = book?.series ?: return
        if (isCataloguingSaga) return
        val volumes = runCatching { client.sagaVolumes(series.id, book?.language) }.getOrNull() ?: return
        if (book?.series?.id != series.id || isCataloguingSaga) return
        sagaVolumes = volumes
        keepSnapshot()
    }

    /** A book added from a shelf photo is described when its page first opens. */
    suspend fun describeIfAwaiting(): Boolean {
        if (book?.awaitingDescription != true) return false
        isDescribing = true
        try {
            show(client.describe(bookId))
            return true
        } catch (error: Exception) {
            reportError(error)
            describeFailed = true
            return false
        } finally {
            isDescribing = false
        }
    }

    suspend fun setStatus(status: ReadingStatus) = mutate(showing = { it.copy(status = status) }) { client.setStatus(bookId, status) }

    suspend fun recordPage(page: Int?, then: ReadingStatus? = null): Boolean {
        errorMessage = null
        if (page != null) mutate { client.recordPage(bookId, page) }
        if (errorMessage == null && then != null) setStatus(then)
        return errorMessage == null
    }

    suspend fun rate(stars: Double) = mutate(showing = { it.copy(rating = stars) }) { client.rate(bookId, stars) }

    /** Clear only the rating, keeping the book on its current shelf. */
    suspend fun removeRating() = mutate(showing = { it.copy(rating = null) }) {
        checkNotNull(client.save(bookId, BookCorrection(), RatingChange.Unrate))
    }

    /**
     * Saves the edit form: the status when it moved, the corrected facts, then the rating when it
     * moved. Returns false when a call failed, so the form stays open.
     */
    suspend fun save(correction: BookCorrection, rating: Double?, status: ReadingStatus? = null): Boolean {
        val current = book ?: return false
        isSaving = true
        try {
            // The status first: a move stamps or clears the reading dates, and the dates the form
            // corrects are those of the status it shows.
            if (status != null && status != current.status) show(client.setStatus(bookId, status))
            val change = when {
                rating == current.rating -> null
                rating == null -> RatingChange.Unrate
                else -> RatingChange.Rate(rating)
            }
            client.save(bookId, correction, change)?.let(::show)
            return true
        } catch (error: Exception) {
            errorMessage = reportError(error)
            return false
        } finally {
            isSaving = false
        }
    }

    suspend fun loadCoverChoices() {
        coverChoices = null
        coverChoicesFailed = null
        try {
            coverChoices = client.coverChoices(bookId)
        } catch (error: Exception) {
            coverChoicesFailed = reportError(error)
        }
    }

    suspend fun chooseCover(choice: CoverChoice): Boolean {
        isSaving = true
        try {
            show(client.chooseCover(bookId, if (choice.source == CoverChoice.Source.PHOTO) null else choice.url))
            return true
        } catch (error: ApiError) {
            errorMessage = if (error.domainCode == "COVER_NOT_AN_IMAGE") {
                L("Cette adresse mène à une page, pas à une image. Ouvrez l'image de la couverture seule, puis copiez son adresse.")
            } else {
                reportError(error)
            }
            return false
        } catch (error: Exception) {
            errorMessage = reportError(error)
            return false
        } finally {
            isSaving = false
        }
    }

    /** Plays it next: first in the listening order, its status unmoved — a book under way leads "En cours", one on the pile stays there. */
    suspend fun queueNext() = mutate { client.queueNext(bookId) }

    suspend fun setFavorite(favorite: Boolean) = mutate(showing = { it.copy(favorite = favorite) }) { client.setFavorite(bookId, favorite) }

    suspend fun setRecommendation(recommendation: BookRecommendation?): Boolean = guarded { client.setRecommendation(bookId, recommendation) }

    suspend fun setGift(gift: BookGift?): Boolean = guarded { client.setGift(bookId, gift) }

    suspend fun setNote(note: String?): Boolean {
        val before = book?.note
        val saved = guarded { client.setNote(bookId, note) }
        // New words are today's: the conversation moves them to its end.
        if (saved && book?.note != before) friendOpinions = friendOpinions.copy(noteDate = if (book?.note == null) null else java.time.Instant.now())
        return saved
    }

    suspend fun setHidden(hidden: Boolean) = mutate(showing = { it.copy(hidden = hidden) }) { client.setHidden(bookId, hidden) }

    suspend fun delete(): Boolean {
        isSaving = true
        try {
            client.delete(bookId)
            cache?.forget()
            return true
        } catch (error: Exception) {
            errorMessage = reportError(error)
            return false
        } finally {
            isSaving = false
        }
    }

    private suspend fun guarded(operation: suspend () -> Book): Boolean {
        isSaving = true
        try {
            show(operation())
            return true
        } catch (error: Exception) {
            errorMessage = reportError(error)
            return false
        } finally {
            isSaving = false
        }
    }

    /**
     * A write that answers the book: a book turned back into one awaiting its description reads
     * again. With [showing], it needs no answer to be drawn: the change shows at once, the page
     * stays usable, and a refusal puts the book back as it was with a shake. Without it (the page
     * reached, from its sheet) the page waits for the record.
     */
    private suspend fun mutate(showing: ((Book) -> Book)? = null, operation: suspend () -> Book) {
        val before = book
        val shown = before?.let { showing?.invoke(it) }
        if (shown != null) book = shown else isSaving = true
        try {
            val answer = operation()
            show(
                if (answer.awaitingDescription && book?.awaitingDescription == false) {
                    runCatching { client.book(bookId) }.getOrNull() ?: answer
                } else {
                    answer
                },
            )
        } catch (error: Exception) {
            if (shown != null) {
                book = before
                refusals += 1
            }
            errorMessage = reportError(error)
        } finally {
            isSaving = false
        }
    }

    fun dismissError() {
        errorMessage = null
    }

    /** A failure of a call the screen made itself, said by the screen's alert. */
    fun fail(error: Throwable) {
        errorMessage = reportError(error)
    }

    suspend fun loadOffer() {
        try {
            offer = client.offer(bookId) ?: EditionOffer()
        } catch (error: Exception) {
            reportError(error)
        }
    }

    /** Shows the edition as awaited at once, while the server looks it up on the web. */
    fun awaitEdition(format: ReleaseFormat) {
        val book = book ?: return
        val pending = AwaitedEdition.pending(format, book)
        offer = offer.copy(awaited = offer.awaited + pending)
        awaiting[format] = scope.async {
            try {
                val edition = client.awaitEdition(bookId, format)
                offer = offer.copy(awaited = offer.awaited.map { if (it.id == pending.id) edition else it })
                edition
            } catch (error: Exception) {
                offer = offer.copy(awaited = offer.awaited.filterNot { it.id == pending.id })
                awaitFailed = reportError(error)
                null
            } finally {
                awaiting.remove(format)
            }
        }
    }

    suspend fun stopAwaiting(edition: AwaitedEdition) {
        var target = edition
        val pending = awaiting[edition.format]
        if (pending != null) {
            offer = offer.copy(awaited = offer.awaited.filterNot { it.id == edition.id })
            target = pending.await() ?: return
        }
        try {
            client.stopAwaiting(target.id)
            offer = offer.copy(awaited = offer.awaited.filterNot { it.id == target.id })
        } catch (error: Exception) {
            awaitFailed = reportError(error)
        }
    }
}

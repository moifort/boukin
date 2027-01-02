import Foundation
import SwiftUI

/// Drives one pass through the camera: capture, scan, review, save.
///
/// A spent allowance is not an error. It is the one outcome that has its own
/// screen — the paywall — so it is matched on the server's `QUOTA_EXHAUSTED`
/// code rather than surfaced as a message the reader can only dismiss.
@MainActor
@Observable
final class ScanViewModel {
    enum Step: Equatable {
        case camera
        case analyzing
        case review
        case noResult
        /// The analysis itself did not come back — a timeout, a dropped
        /// connection, a model error — as opposed to answering that no book was
        /// there. The photo is kept, so the reader can run it again.
        case failed
    }

    private(set) var step: Step
    /// The shot being analysed, kept so a failed analysis can be run again on
    /// it, and so the waiting screen can show the reader their own cover under
    /// the scan rather than a generic loader.
    private(set) var capturedCover: Data?
    private(set) var draft: BookDraft?
    /// The record the reader already keeps of the book under review, if any.
    private(set) var ownedCopy: Book?
    /// Why the step is `.failed`, in the reader's words.
    private(set) var failure: String?
    /// The title being looked up, kept so a failed lookup can be run again.
    private(set) var typedTitle: String?
    /// The shared page being looked up, kept for the same reason.
    private(set) var sharedLink: String?
    var error: String?
    var paywallShown = false
    private(set) var isSaving = false
    /// The editions in the app's language the book under review may be
    /// awaited in, as the server says for its language and format.
    private(set) var awaitable: [ReleaseFormat] = []
    /// The formats the book under review may be wished for in, and so taken
    /// in from its "+": the book, and its recording once the server found it.
    private(set) var wishable: [ReleaseFormat] = []
    /// The wish the reader made for the book under review, and the editions
    /// of it they await. The review says so; wishing again brings it to the
    /// top of the wishlist.
    private(set) var wanted: [WishlistEntry] = []
    /// The language and format everything under the review was asked for: a
    /// review taken up again on them asks nothing again.
    private var loadedEdition: Edition?
    /// Its loading, the model's own rather than the page's: put away while the
    /// saga's catalogue is built, the review never has it built, and paid,
    /// twice.
    private var loading: Task<Void, Never>?

    private struct Edition: Equatable {
        let language: BookLanguage?
        let format: BookFormat
    }
    /// The scanned book's saga, every volume of it, as its page will list them.
    private(set) var sagaVolumes: [SeriesStripItem] = []
    /// Whether the saga's catalogue is being built, the first time anyone
    /// opens it, a few seconds.
    private(set) var isCataloguingSaga = false
    /// Community rating loaded asynchronously once the review opens so the scan
    /// itself never waits on Amazon or Audible.
    private(set) var communityRating: CommunityRating?

    private let client: ScanClient
    /// How a book saved here reached the library: a scan, a typed title, a share.
    /// The camera taken up after a share makes it a scan.
    private var origin: BookOrigin.Kind
    /// Where the pass begins, and what stays drawn behind the paywall.
    private var firstStep: Step

    /// `opensCamera` is false for a page or a photo shared, a photo picked and
    /// a title typed: there is already something to analyse, so the first
    /// frame is the analysis. A viewfinder drawn before it, even for an
    /// instant, starts the camera nobody asked for.
    init(origin: BookOrigin.Kind = .scan, opensCamera: Bool = true, client: ScanClient) {
        self.origin = origin
        self.client = client
        let first: Step = opensCamera ? .camera : .analyzing
        firstStep = first
        step = first
    }

    func capture(_ jpeg: Data) async {
        capturedCover = jpeg
        typedTitle = nil
        sharedLink = nil
        step = .analyzing
        track(.scanStarted)
        do {
            let scanned = try await client.scan(jpeg)
            guard scanned.recognized, let title = scanned.title, !title.isEmpty else {
                track(.scanNoResult)
                step = .noResult
                return
            }
            track(.scanSucceeded)
            draft = proposal(from: scanned)
            ownedCopy = scanned.ownedCopy
            communityRating = scanned.communityRating
            step = .review
        } catch let error as APIError where error.opensSubscription {
            track(.scanBlockedByQuota)
            step = firstStep
            paywallShown = true
        } catch {
            track(.scanFailed)
            failure = reportError(error)
            step = .failed
        }
    }

    /// The scan's draft, saying it was shared to the app when it was and no
    /// network was read off it.
    private func proposal(from scanned: ScannedBook) -> BookDraft {
        var draft = scanned.asDraft
        if origin == .share, draft.sharedOn == nil { draft.sharedOn = .other }
        return draft
    }

    /// The photo handed over is no image the phone can read: said as a cover
    /// nobody recognized, rather than left on an analysis that never ends.
    func photoIsUnreadable() {
        step = .noResult
    }

    /// Looks a book up from a page the reader shared from Safari or a bookshop.
    func lookUp(link: String) async {
        capturedCover = nil
        typedTitle = nil
        sharedLink = link
        step = .analyzing
        track(.scanStarted)
        do {
            let scanned = try await client.lookUpLink(link)
            guard scanned.recognized, let found = scanned.title, !found.isEmpty else {
                track(.scanNoResult)
                step = .noResult
                return
            }
            track(.scanSucceeded)
            draft = proposal(from: scanned)
            ownedCopy = scanned.ownedCopy
            communityRating = scanned.communityRating
            step = .review
        } catch let error as APIError where error.opensSubscription {
            track(.scanBlockedByQuota)
            step = firstStep
            paywallShown = true
        } catch {
            track(.scanFailed)
            failure = reportError(error)
            step = .failed
        }
    }

    /// Looks a book up from a title typed as remembered: the same proposal as
    /// a scan, with no cover to sweep on the waiting screen.
    func lookUp(title: String) async {
        capturedCover = nil
        typedTitle = title
        step = .analyzing
        track(.scanStarted)
        do {
            let scanned = try await client.lookUpTitle(title)
            guard scanned.recognized, let found = scanned.title, !found.isEmpty else {
                track(.scanNoResult)
                step = .noResult
                return
            }
            track(.scanSucceeded)
            draft = proposal(from: scanned)
            ownedCopy = scanned.ownedCopy
            communityRating = scanned.communityRating
            step = .review
        } catch let error as APIError where error.opensSubscription {
            track(.scanBlockedByQuota)
            step = firstStep
            paywallShown = true
        } catch {
            track(.scanFailed)
            failure = reportError(error)
            step = .failed
        }
    }

    /// Runs the analysis again on the shot that failed. It spends nothing extra:
    /// a failed scan is not counted, and one that completed server-side after the
    /// app stopped waiting is answered from the cache.
    func retry() async {
        failure = nil
        if let jpeg = capturedCover {
            await capture(jpeg)
        } else if let typedTitle {
            await lookUp(title: typedTitle)
        } else if let sharedLink {
            await lookUp(link: sharedLink)
        } else {
            step = .camera
        }
    }

    /// Saves what the reader approved. The review screen is the safety net
    /// against a misread cover, so nothing reaches the library before this.
    /// Adds the book, then awaits the editions asked for. A saga the reader
    /// renamed on the review is not the one the scan keyed, so the book is
    /// added without it and then filed by name, as the edit form files one:
    /// the server joins the saga the reader holds by that name, or keys a new
    /// one.
    func save(_ draft: BookDraft, series placement: SeriesPlacement? = nil) async -> Book? {
        isSaving = true
        defer { isSaving = false }
        do {
            var added = draft
            added.origin = BookOrigin(origin)
            if placement != nil { added.series = nil }
            var book = try await client.add(added)
            track(.bookAdded(source: .scan))
            if let placement {
                var correction = BookCorrection()
                correction.series = .set(placement)
                do {
                    book = try await client.update(book.id, correction)
                } catch {
                    // The book is in: only its saga is missing, which its
                    // sheet can file afterwards.
                    _ = reportError(error)
                }
            }
            if let recommendation = draft.recommendation {
                do {
                    book = try await client.recommend(book.id, recommendation)
                } catch {
                    // The book is in: only who recommended it is missing,
                    // which its page records in one tap.
                    _ = reportError(error)
                }
            }
            if draft.rating > 0 || draft.favorite {
                do {
                    // The stars first: the heart then keeps them.
                    if draft.rating > 0 {
                        book = try await client.rate(book.id, draft.rating)
                    }
                    if draft.favorite {
                        book = try await client.setFavorite(book.id, true)
                    }
                } catch {
                    // The book is in: only its stars or its heart are missing,
                    // which its page gives in one tap.
                    _ = reportError(error)
                }
            }
            return book
        } catch {
            self.error = reportError(error)
            return nil
        }
    }

    /// Puts the book on the wishlist rather than the shelf. Nil when the
    /// server refused it: the review stays open, its error said.
    func wish(_ draft: BookDraft) async -> Wish? {
        isSaving = true
        defer { isSaving = false }
        do {
            return try await client.wish(draft)
        } catch {
            self.error = reportError(error)
            return nil
        }
    }

    /// Everything the review draws under the book, for its language and
    /// format. Taken up again on the same ones, nothing is asked: the saga's
    /// catalogue is a paid call the first time.
    func loadReview(language: BookLanguage?, format: BookFormat) async {
        let edition = Edition(language: language, format: format)
        if edition != loadedEdition {
            loadedEdition = edition
            loading?.cancel()
            loading = Task {
                async let awaitable: Void = loadAwaitable(language: language, format: format)
                async let saga: Void = loadSagaVolumes(language: language)
                async let rating: Void = loadPublicRating(language: language, format: format)
                _ = await (awaitable, saga, rating)
            }
        }
        await loading?.value
    }

    /// Asked again whenever the language or the format is corrected: a book
    /// switched to the app's language is left only its recording to await. A
    /// failure leaves the offer out — the book's page makes it once added.
    func loadAwaitable(language: BookLanguage?, format: BookFormat) async {
        guard let language else {
            awaitable = []
            return
        }
        async let wishable: Void = loadWishable(language: language, format: format)
        do {
            awaitable = try await client.awaitableFormats(language, format)
        } catch {
            _ = reportError(error)
        }
        await wishable
    }

    /// What the reader keeps of the book as they corrected it: asked again
    /// each time the review is taken up. A failure says nothing and keeps what
    /// was known.
    func loadHoldings(of draft: BookDraft) async {
        guard !draft.title.isEmpty, let author = draft.authors.first else { return }
        do {
            let holdings = try await client.holdings(draft.title, author, draft.isbn13)
            // Corrected again meanwhile: that answer is for another book.
            guard !Task.isCancelled else { return }
            withAnimation(.smooth) {
                ownedCopy = holdings.ownedCopy
                wanted = holdings.wanted
            }
        } catch {
            _ = reportError(error)
        }
    }

    /// Asked with the awaitable editions. A failure leaves the book alone.
    private func loadWishable(language: BookLanguage, format: BookFormat) async {
        guard let draft, !draft.title.isEmpty, let author = draft.authors.first else {
            wishable = []
            return
        }
        do {
            wishable = try await client.wishableFormats(draft.title, author, language, format)
        } catch {
            wishable = []
            _ = reportError(error)
        }
    }

    /// The saga's volumes in the edition reviewed: the same row a book's page
    /// draws. The stored catalogue at once; when none lists a volume the
    /// reader lacks, the catalogue built next — a saga nobody opened yet has
    /// none, and its row would be the scanned book alone. One grounded call,
    /// paid once for every reader of the edition, named after the saga as
    /// the cover gave it.
    func loadSagaVolumes(language: BookLanguage?) async {
        guard let series = draft?.series, !series.id.isEmpty else {
            sagaVolumes = []
            return
        }
        do {
            let stored = try await client.sagaVolumes(series.id, language)
            withAnimation(.snappy) { sagaVolumes = stored }
            guard !stored.listsLackingVolume else { return }
            let proposal = draft?.authors.first.map { SeriesProposal(name: series.name, author: $0) }
            withAnimation(.snappy) { isCataloguingSaga = true }
            defer { withAnimation(.snappy) { isCataloguingSaga = false } }
            let built = try await client.cataloguedSagaVolumes(series.id, language, proposal)
            // The reader may have renamed the saga or retaken the photo since.
            guard built.listsLackingVolume, draft?.series?.id == series.id else { return }
            withAnimation(.snappy) { sagaVolumes = built }
        } catch {
            _ = reportError(error)
        }
    }

    /// Loads the community rating in the background while the reader reviews
    /// the scanned record so the scan itself never waits on Amazon or Audible.
    func loadPublicRating(language: BookLanguage?, format: BookFormat) async {
        guard let draft, !draft.title.isEmpty else {
            communityRating = nil
            return
        }
        let title = draft.title
        let author = draft.authors.first
        let effectiveLanguage = language ?? BookLanguage.app ?? .fr
        do {
            let rating = try await client.publicRating(title, author, effectiveLanguage, format)
            guard self.draft?.title == title else { return }
            withAnimation(.snappy) { communityRating = rating }
        } catch {
            // A failed rating lookup leaves the review clean; the book page asks later.
        }
    }

    /// The proposals under the review's sheets: a convenience, nil on failure.
    func vocabulary() async -> BookVocabulary? {
        try? await client.vocabulary()
    }

    func subgenres() async -> [String] {
        (try? await client.subgenres()) ?? []
    }

    /// Reviews a volume of the saga opened from the row: no scan, the draft
    /// and the row given.
    func review(_ draft: BookDraft, sagaVolumes: [SeriesStripItem]) {
        self.draft = draft
        self.sagaVolumes = sagaVolumes
        step = .review
    }

    func retake() {
        capturedCover = nil
        typedTitle = nil
        sharedLink = nil
        failure = nil
        draft = nil
        ownedCopy = nil
        wanted = []
        loadedEdition = nil
        loading?.cancel()
        communityRating = nil
        sagaVolumes = []
        origin = .scan
        firstStep = .camera
        step = .camera
    }
}

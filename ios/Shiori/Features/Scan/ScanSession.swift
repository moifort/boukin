import Foundation

/// What the reader corrected on a review, and where they had scrolled it:
/// kept apart from the page, which is gone while the review is put away.
@MainActor
@Observable
final class ScanReviewEdits {
    var draft: BookDraft
    var renamedSeries: SeriesPlacement?
    /// True once the reader changes the scanned title or author, so the
    /// previous book's rating is not shown under the new identity.
    var ratingCleared = false
    /// Written on every frame of a scroll and read only as the page opens.
    @ObservationIgnored var scrollOffset: CGFloat = 0

    init(draft: BookDraft) {
        self.draft = draft
    }
}

/// One pass through the scan, from the camera to the book added or left. It
/// outlives its screen: put away as a floating cover, the review is taken up
/// again exactly as it was. In memory only, the photo and the proposal with it.
@MainActor
@Observable
final class ScanSession: Identifiable {
    nonisolated let id = UUID()
    let start: ScanScreen.Start
    let client: ScanClient
    let viewModel: ScanViewModel
    /// A volume of the scanned book's saga the reader lacks, opened from the row.
    var openLacking: ScanVolumeSession?
    /// A book of this scan is on its way in, the scanned one or a volume of
    /// its saga: the floating cover then says so.
    var isSaving = false
    /// The review waits as a floating cover: a refusal met meanwhile is kept
    /// for the reader's return.
    var isPutAway = false
    /// When it last came to the front, which orders the floating covers.
    var frontedAt = Date.now
    /// Set as the pass begins, so taking it up again analyses nothing twice.
    @ObservationIgnored var hasBegun = false
    @ObservationIgnored private var edits: ScanReviewEdits?

    init(start: ScanScreen.Start, origin: BookOrigin.Kind? = nil, client: ScanClient = .live) {
        self.start = start
        self.client = client
        viewModel = ScanViewModel(origin: origin ?? start.origin, opensCamera: start.opensCamera, client: client)
    }

    /// Whether there is a book to put away: before the review, closing the
    /// scan ends it.
    var isReviewing: Bool { viewModel.step == .review && viewModel.draft != nil }

    /// The addition was refused while the review was away.
    var hasFailed: Bool { viewModel.error != nil }

    /// The corrections of the review of `draft`, the same ones each time.
    func edits(of draft: BookDraft) -> ScanReviewEdits {
        if let edits { return edits }
        let edits = ScanReviewEdits(draft: draft)
        self.edits = edits
        return edits
    }

    /// The book as its floating cover draws it: as corrected.
    var cover: Book? {
        guard let draft = viewModel.draft else { return nil }
        return edits(of: draft).draft.asReviewedBook
    }
}

import Foundation

/// A volume of the scanned book's saga under review, opened from its row, and
/// the next one opened from it. Held by the scan: put away and taken up again,
/// the reader finds it as they left it.
@MainActor
@Observable
final class ScanVolumeSession: Identifiable {
    nonisolated let id = UUID()
    let viewModel: ScanViewModel
    let describer: ReleaseDescriber
    var openLacking: ScanVolumeSession?

    private let lacking: DiscoveryVolume
    /// The book scanned: its edition is the one the volume is reviewed in.
    private let scanned: BookDraft
    private let client: ScanClient
    private let discover: DiscoverClient
    @ObservationIgnored private var edits: ScanReviewEdits?
    @ObservationIgnored private var editsDescribed = false

    init(lacking: DiscoveryVolume, of scanned: BookDraft, client: ScanClient, discover: DiscoverClient = .live) {
        self.lacking = lacking
        self.scanned = scanned
        self.client = client
        self.discover = discover
        let item = ReleaseItem.sagaVolume(seriesId: lacking.saga.series.seriesId, number: lacking.volume.number)
        describer = ReleaseDescriber(release: lacking.volume.release) { try await discover.describe(item) }
        viewModel = ScanViewModel(origin: .scan, client: client)
        viewModel.review(draft, sagaVolumes: [])
    }

    /// The volume as the catalogue or its description says it, in the
    /// scanned book's edition and saga, at its own number.
    var draft: BookDraft {
        var draft = lacking.draft(from: lacking.book(of: describer.release))
        draft.authors = draft.authors.isEmpty ? scanned.authors : draft.authors
        draft.format = scanned.format
        draft.media = scanned.media
        draft.language = scanned.language
        if let series = scanned.series {
            draft.series = SeriesMembership(id: series.id, name: series.name, volume: lacking.volume.number, kind: .main)
        }
        return draft
    }

    /// The reader's corrections, begun again once the volume is described.
    func currentEdits() -> ScanReviewEdits {
        if let edits, editsDescribed == describer.release.described { return edits }
        let edits = ScanReviewEdits(draft: draft)
        self.edits = edits
        editsDescribed = describer.release.described
        return edits
    }

    func open(_ next: DiscoveryVolume) {
        openLacking = ScanVolumeSession(lacking: next, of: scanned, client: client, discover: discover)
    }
}

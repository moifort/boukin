import SwiftUI

/// A volume of the scanned book's saga that the reader lacks, tapped in the
/// review's row: the same review as the scan's — "Ajouter" and "Ajouter la
/// série", each with its menu — drawn from the catalogue in the scanned
/// edition, then from the volume's description once the server gave it. No
/// scan is spent. What it asks is carried out by the scan, as the review's.
struct ScanVolumeScreen: View {
    typealias Perform = @MainActor (ScanReviewAction, ScanViewModel, @escaping @MainActor (DiscoveryVolume) -> Void) async -> Void

    let volume: ScanVolumeSession
    let perform: Perform

    private var viewModel: ScanViewModel { volume.viewModel }
    private var described: Bool { volume.describer.release.described }

    var body: some View {
        ScanReviewPage(
            draft: volume.draft,
            edits: volume.currentEdits(),
            ownedCopy: viewModel.ownedCopy,
            isSaving: viewModel.isSaving,
            awaitable: viewModel.awaitable,
            wishable: viewModel.wishable,
            wanted: viewModel.wanted,
            sagaVolumes: viewModel.sagaVolumes,
            isCataloguingSaga: viewModel.isCataloguingSaga,
            loadSubgenres: viewModel.subgenres,
            loadVocabulary: viewModel.vocabulary,
            leadsScan: false
        ) { action in
            await perform(action, viewModel) { volume.open($0) }
        }
        // Once described: the page drawn again would take the bubble away.
        .discoveryTips(described ? [.hideScanned] : [])
        // Drawn again once described: the edits begin again.
        .id(described)
        .task { await volume.describer.describe() }
        .pushesDetail(item: Bindable(volume).openLacking) { next in
            ScanVolumeScreen(volume: next, perform: perform)
        }
        .alert(
            "Ajout impossible",
            isPresented: .init(
                get: { viewModel.error != nil },
                set: { if !$0 { viewModel.error = nil } }
            )
        ) {
            Button("OK", role: .cancel) { viewModel.error = nil }
        } message: {
            Text(viewModel.error ?? "")
        }
    }
}

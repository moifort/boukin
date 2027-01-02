import SwiftUI

/// A volume announced, connected: opened from the Books shelf of Découvrir,
/// from the home page, or from its row on the saga screen. Describes it as it
/// opens, lays out its saga's row, adds it, turns the saga's alerts on or off,
/// and pushes its saga or one of the reader's volumes.
struct AnnouncedVolumeScreen: View {
    /// Whether the page links to its saga. Not when it was opened from the saga
    /// screen, which is right under it.
    private let linksToSaga: Bool

    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var viewModel: AnnouncedVolumeViewModel
    @State private var showsSaga = false
    @State private var openedVolume: Book?
    @State private var openedLacking: DiscoveredVolume?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }


    init(
        saga: SagaDiscovery,
        volume: DiscoveredVolume,
        linksToSaga: Bool = true,
        client: DiscoverClient = .live,
        coverClient: ReleaseCoverClient = .live
    ) {
        self.coverClient = coverClient
        self.linksToSaga = linksToSaga
        _viewModel = State(initialValue: AnnouncedVolumeViewModel(
            opened: DiscoveryVolume(saga: saga, volume: volume),
            client: client
        ))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        // Taken up again, it is no longer over its saga's page.
        linksToSaga = true
        coverClient = page.coverClient
        _viewModel = State(initialValue: page.viewModel)
    }

    var body: some View {
        AnnouncedVolumePage(
            opened: viewModel.opened,
            shown: viewModel.shown,
            isDescribing: viewModel.isDescribing,
            described: viewModel.described,
            added: viewModel.added,
            linksToSaga: linksToSaga,
            isFollowed: viewModel.isFollowed,
            taken: viewModel.taken,
            isWished: viewModel.isWished,
            refusals: viewModel.refusals,
            awaitable: viewModel.awaitable,
            sagaVolumes: viewModel.sagaVolumes,
            isCataloguingSaga: viewModel.isCataloguingSaga,
            showsClose: closing.showsCloseButton
        ) { action in
            switch action {
            case .close: dismiss()
            case .chooseCover: choosesCover = true
            case let .add(addition, format, hidden): await viewModel.add(addition, format, hidden: hidden)
            case .undoAdd: await viewModel.undoAdd()
            case let .known(known): await viewModel.know(known)
            case .toggleWish: await viewModel.toggleWish()
            case let .awaitEdition(format): await viewModel.awaitEdition(format)
            case .openSaga: showsSaga = true
            case .toggleFollowed: await viewModel.toggleFollowed()
            case let .openVolume(book): openedVolume = book
            case let .openLacking(volume): openedLacking = volume
            }
        }
        .putsAway("volume-\(viewModel.opened.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.awaitAudioToAdd, .reportError])
        .task { await viewModel.describe() }
        .releaseCoverPicker(
            isPresented: $choosesCover,
            book: viewModel.shown,
            releaseKey: viewModel.releaseKey,
            client: coverClient,
            onChosen: viewModel.drawCover
        )
        .task { await viewModel.loadSaga() }
        .task { await viewModel.loadOffer() }
        .reloadsOnWideChange { await viewModel.loadSaga() }
        .navigationDestination(item: $openedVolume) { book in
            BookScreen(book: book)
                .closesAsPushed()
        }
        .navigationDestination(item: $openedLacking) { volume in
            AnnouncedVolumeScreen(saga: viewModel.opened.saga, volume: volume, linksToSaga: linksToSaga)
                .closesAsPushed()
        }
        .navigationDestination(isPresented: $showsSaga) {
            SeriesScreen(seriesId: viewModel.opened.saga.series.seriesId, opening: SeriesOpening(viewModel.opened.saga.series))
                .closesAsPushed()
        }
        .alert(
            "Ajout impossible",
            isPresented: .init(get: { viewModel.addFailed != nil }, set: { if !$0 { viewModel.addFailed = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.addFailed = nil }
        } message: {
            Text(viewModel.addFailed ?? "")
        }
    }
}

#Preview("Smoke") {
    NavigationStack {
        AnnouncedVolumeScreen(
            saga: .preview,
            volume: SagaDiscovery.preview.releases.next!,
            client: .preview,
            coverClient: .preview
        )
    }
}

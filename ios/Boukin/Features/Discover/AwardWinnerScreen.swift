import SwiftUI

/// An award winner, connected: opened from Découvrir or the feed. Describes it
/// as it opens; what the reader decides stays on the page, which the opener's
/// list catches up with once it closes.
struct AwardWinnerScreen: View {
    /// The winners listed beside it, for the row at the foot of its page.
    private let others: [AwardWinner]
    private let client: DiscoverClient

    /// Turned down, or taken back: the list that opened it follows, out of
    /// sight behind the page.
    private let onTurnedDown: (Bool) -> Void

    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var viewModel: AwardWinnerViewModel
    @State private var choices = DiscoveryChoices()
    @State private var openWinner: AwardWinner?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    init(
        winner: AwardWinner,
        others: [AwardWinner] = [],
        client: DiscoverClient = .live,
        coverClient: ReleaseCoverClient = .live,
        onTurnedDown: @escaping (Bool) -> Void = { _ in }
    ) {
        self.others = others
        self.coverClient = coverClient
        self.onTurnedDown = onTurnedDown
        self.client = client
        _viewModel = State(initialValue: AwardWinnerViewModel(winner: winner, client: client))
    }

    /// Asks the server. A refusal turned down once the page has closed by
    /// itself still gives the book back to the list that opened it.
    private func choose(_ winner: AwardWinner, _ choice: DiscoveryChoice) async -> Bool {
        let taken = await viewModel.choose(winner, choice)
        if !taken, choice == .notInterested { onTurnedDown(false) }
        return taken
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        others = page.others
        client = page.client
        onTurnedDown = page.onTurnedDown
        coverClient = page.coverClient
        _viewModel = State(initialValue: page.viewModel)
        _choices = State(initialValue: page.choices)
    }

    var body: some View {
        AwardWinnerPage(
            winner: viewModel.winner,
            shown: viewModel.shown,
            storeURL: viewModel.storeURL,
            others: others.filter { $0.id != viewModel.winner.id },
            isDescribing: viewModel.isDescribing,
            sagaVolumes: viewModel.saga.volumes(drawing: viewModel.shown),
            isCataloguingSaga: viewModel.saga.isCataloguing,
            sagaCurrentId: viewModel.saga.currentId,
            showsClose: closing.showsCloseButton,
            choices: choices,
            isCovered: choosesCover || openPerson != nil,
            onChoice: choose
        ) { action in
            switch action {
            case .close: dismiss()
            case let .openWinner(winner): openWinner = winner
            case .chooseCover: choosesCover = true
            case .openSaga: openedFromSaga = viewModel.saga.destination.map { .saga($0) }
            case let .openSagaVolume(book): openedFromSaga = .volume(book)
            case let .openSagaLacking(volume): openedFromSaga = .lacking(volume)
            }
        }
        .putsAway("award-\(viewModel.winner.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .alert(
            "Action impossible",
            isPresented: Binding(get: { viewModel.actionError != nil }, set: { if !$0 { viewModel.actionError = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.actionError = nil }
        } message: {
            Text(viewModel.actionError ?? "")
        }
        .onChange(of: choices.isTurnedDown(viewModel.winner)) { _, turnedDown in onTurnedDown(turnedDown) }
        .discoveryTips([.awaitAudioToAdd, .reportError])
        .task { await viewModel.describe() }
        .task(id: viewModel.namedSeriesId) { await viewModel.loadSaga() }
        .reloadsOnWideChange { await viewModel.saga.refresh() }
        .releaseSagaDestinations($openedFromSaga, saga: viewModel.saga)
        .releaseCoverPicker(
            isPresented: $choosesCover,
            book: viewModel.shown,
            releaseKey: viewModel.releaseKey,
            client: coverClient,
            onChosen: viewModel.drawCover
        )
        .pushesDetail(item: $openWinner) { winner in
            AwardWinnerScreen(winner: winner, others: others, client: client, coverClient: coverClient)
        }
    }
}

#Preview("Smoke") {
    NavigationStack {
        AwardWinnerScreen(winner: .preview, others: [.goncourtPreview], client: .preview, coverClient: .preview)
    }
}

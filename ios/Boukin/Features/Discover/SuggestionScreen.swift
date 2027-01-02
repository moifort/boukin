import SwiftUI

/// A suggestion, connected: opened from Découvrir's discoveries line or the
/// home page. Describes it as it opens; what the reader decides stays on the
/// page, which the opener's line catches up with once it closes.
struct SuggestionScreen: View {
    /// The opener's own way of asking the server, the home's; nil, the page's.
    private let onChoice: ((Suggestion, DiscoveryChoice) async -> Bool)?

    /// Turned down, or taken back: the list that opened it follows, out of
    /// sight behind the page.
    private let onTurnedDown: (Bool) -> Void

    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var viewModel: SuggestionViewModel
    @State private var choices: DiscoveryChoices
    @State private var openReference: SuggestionReference?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }


    init(
        suggestion: Suggestion,
        client: DiscoverClient = .live,
        choices: DiscoveryChoices = DiscoveryChoices(),
        coverClient: ReleaseCoverClient = .live,
        onTurnedDown: @escaping (Bool) -> Void = { _ in },
        onChoice: ((Suggestion, DiscoveryChoice) async -> Bool)? = nil
    ) {
        self.onChoice = onChoice
        self.coverClient = coverClient
        self.onTurnedDown = onTurnedDown
        _choices = State(initialValue: choices)
        _viewModel = State(initialValue: SuggestionViewModel(suggestion: suggestion, client: client))
    }

    /// Asks the server. A refusal turned down once the page has closed by
    /// itself still gives the book back to the list that opened it.
    private func choose(_ suggestion: Suggestion, _ choice: DiscoveryChoice) async -> Bool {
        let taken = await (onChoice ?? viewModel.choose)(suggestion, choice)
        if !taken, choice == .notInterested { onTurnedDown(false) }
        return taken
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        onChoice = page.onChoice
        onTurnedDown = page.onTurnedDown
        coverClient = page.coverClient
        _viewModel = State(initialValue: page.viewModel)
        _choices = State(initialValue: page.choices)
    }

    var body: some View {
        SuggestionPage(
            suggestion: viewModel.suggestion,
            shown: viewModel.shown,
            storeURL: viewModel.storeURL,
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
            case .close:
                dismiss()
            case let .openReference(reference):
                openReference = reference
            case .chooseCover:
                choosesCover = true
            case .openSaga:
                openedFromSaga = viewModel.saga.destination.map { .saga($0) }
            case let .openSagaVolume(book):
                openedFromSaga = .volume(book)
            case let .openSagaLacking(volume):
                openedFromSaga = .lacking(volume)
            }
        }
        .putsAway("suggestion-\(viewModel.suggestion.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .alert(
            "Action impossible",
            isPresented: Binding(get: { viewModel.actionError != nil }, set: { if !$0 { viewModel.actionError = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.actionError = nil }
        } message: {
            Text(viewModel.actionError ?? "")
        }
        .onChange(of: choices.isTurnedDown(viewModel.suggestion)) { _, turnedDown in onTurnedDown(turnedDown) }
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
        // A saga cited by name opens the saga's page; a book, its own.
        .pushesDetail(item: $openReference) { reference in
            if reference.citesSaga, let seriesId = reference.seriesId {
                SeriesScreen(seriesId: seriesId)
            } else {
                BookScreen(bookId: reference.bookId)
            }
        }
    }
}

#Preview("Smoke") {
    NavigationStack {
        SuggestionScreen(suggestion: .preview, client: .preview, coverClient: .preview)
    }
}

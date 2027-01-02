import SwiftUI

/// A book an author's page offers to discover, or a recording a narrator's
/// page does, connected: opened from its « À découvrir » rail. Describes it as it opens; what the reader makes of it
/// stays on the page, which can take it back.
struct AuthorWorkScreen: View {
    /// Called on the way back when something was added from here.
    private let onChanged: () -> Void
    /// Which book it is, for its page put away.
    private let item: ReleaseItem
    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var viewModel: AuthorWorkViewModel
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    init(
        work: AuthorWork,
        item: ReleaseItem,
        author: String,
        client: DiscoverClient = .live,
        origin: BookOrigin.Kind = .author,
        wishOrigin: Wish.Origin = .author,
        coverClient: ReleaseCoverClient = .live,
        onChanged: @escaping () -> Void = {}
    ) {
        self.onChanged = onChanged
        self.item = item
        self.coverClient = coverClient
        _viewModel = State(initialValue: AuthorWorkViewModel(
            work: work, item: item, author: author, client: client, origin: origin, wishOrigin: wishOrigin
        ))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        onChanged = page.onChanged
        item = page.item
        coverClient = page.coverClient
        _viewModel = State(initialValue: page.viewModel)
    }

    var body: some View {
        AuthorWorkPage(
            shown: viewModel.shown,
            store: viewModel.store,
            releaseDate: viewModel.releaseDate,
            isUpcoming: viewModel.isUpcoming,
            isDescribing: viewModel.isDescribing,
            taken: viewModel.taken,
            isWished: viewModel.isWished,
            refusals: viewModel.refusals,
            showsClose: closing.showsCloseButton,
            onClose: dismiss,
            onAdd: { await viewModel.add($0, $1, hidden: $2) },
            onUndo: viewModel.undoAdd,
            onKnow: viewModel.know,
            onToggleWish: viewModel.toggleWish,
            onAwait: viewModel.awaitEdition,
            sagaVolumes: viewModel.saga.volumes(drawing: viewModel.shown),
            isCataloguingSaga: viewModel.saga.isCataloguing,
            sagaCurrentId: viewModel.saga.currentId,
            onOpenSaga: { openedFromSaga = viewModel.saga.destination.map { .saga($0) } },
            onOpenSagaVolume: { openedFromSaga = .volume($0) },
            onOpenSagaLacking: { openedFromSaga = .lacking($0) },
            onChooseCover: { choosesCover = true }
        )
        .putsAway("work-\(item)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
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
        .onDisappear { if viewModel.changedLibrary { onChanged() } }
        .alert(
            "Action impossible",
            isPresented: .init(get: { viewModel.actionError != nil }, set: { if !$0 { viewModel.actionError = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.actionError = nil }
        } message: {
            Text(viewModel.actionError ?? "")
        }
    }
}

#Preview("Smoke") {
    NavigationStack {
        AuthorWorkScreen(
            work: .preview,
            item: .authorWork(authorKey: "stuart-turton", title: AuthorWork.preview.title),
            author: "Stuart Turton",
            client: .preview,
            coverClient: .preview
        )
    }
}

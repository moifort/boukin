import SwiftUI

/// An awaited edition, connected: opened from the home page, "Actualités",
/// the pile, the wishlist, an author's page or a book's. Describes it as it
/// opens. Giving it up is the opener's when it holds the list the edition
/// leaves and passes `onStop`; otherwise the screen gives it up itself, and
/// the lists read it again on the notice the call posts.
struct AwaitedEditionScreen: View {
    private let onStop: (() -> Void)?

    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var viewModel: AwaitedEditionViewModel
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var editsRecommendation = false
    @State private var openedRecommender: Recommender?
    @State private var portrait: RecommenderPortrait
    @Environment(KnownPeople.self) private var known: KnownPeople?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }


    init(
        edition: AwaitedEdition,
        client: DiscoverClient = .live,
        coverClient: ReleaseCoverClient = .live,
        influencers: InfluencersClient = .live,
        onStop: (() -> Void)? = nil
    ) {
        _portrait = State(initialValue: RecommenderPortrait(client: influencers))
        self.onStop = onStop
        self.coverClient = coverClient
        _viewModel = State(initialValue: AwaitedEditionViewModel(edition: edition, client: client))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        // Its opener may be gone by then: the page gives the edition up itself.
        onStop = nil
        coverClient = page.coverClient
        _portrait = State(initialValue: page.portrait)
        _viewModel = State(initialValue: page.viewModel)
    }

    /// Off the wish list, by the opener or from here: the page closes.
    private func stopAwaiting() async {
        if let onStop {
            onStop()
            dismiss()
        } else if await viewModel.stopAwaiting() {
            dismiss()
        }
    }

    var body: some View {
        AwaitedEditionPage(
            edition: viewModel.edition,
            shown: viewModel.shown,
            store: viewModel.store,
            storeAnswer: viewModel.storeAnswer,
            isDescribing: viewModel.isDescribing,
            added: viewModel.added,
            taken: viewModel.taken,
            refusals: viewModel.refusals,
            sagaVolumes: viewModel.saga.volumes(drawing: viewModel.shown),
            isCataloguingSaga: viewModel.saga.isCataloguing,
            sagaCurrentId: viewModel.saga.currentId,
            showsClose: closing.showsCloseButton,
            recommenderAvatar: known?.avatar(of: viewModel.edition.recommendedBy),
            recommenderPortrait: portrait.url
        ) { action in
            switch action {
            case .close:
                dismiss()
            case let .add(addition, hidden):
                await viewModel.add(addition, hidden: hidden)
            case .undoAdd:
                await viewModel.undoAdd()
            case .stopAwaiting:
                await stopAwaiting()
            case let .known(known):
                if await viewModel.know(known) { await stopAwaiting() }
            case let .openVolume(book):
                openedFromSaga = .volume(book)
            case let .openLacking(volume):
                openedFromSaga = .lacking(volume)
            case .openSaga:
                openedFromSaga = viewModel.saga.destination.map { .saga($0) }
            case .chooseCover:
                choosesCover = true
            case .editRecommendation:
                editsRecommendation = true
            case let .openRecommender(recommender):
                openedRecommender = recommender.resolved(among: Recommender.friendsKept)
            }
        }
        .putsAway("awaited-\(viewModel.edition.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
        .opensRecommender($openedRecommender, portrait: portrait)
        .task(id: viewModel.edition.recommender) {
            known?.recognize([viewModel.edition.recommendedBy])
            await portrait.load(name: viewModel.edition.recommender?.accountName)
        }
        .sheet(isPresented: $editsRecommendation) {
            RecommendationSheet(current: viewModel.edition.recommendation, onSave: viewModel.setRecommendation)
        }
        .task { await viewModel.describe() }
        .releaseCoverPicker(
            isPresented: $choosesCover,
            book: viewModel.shown,
            releaseKey: viewModel.releaseKey,
            client: coverClient,
            onChosen: viewModel.drawCover
        )
        .task(id: viewModel.namedSeriesId) { await viewModel.loadSaga() }
        .reloadsOnWideChange {
            await viewModel.loadSaga()
            await viewModel.saga.refresh()
        }
        .releaseSagaDestinations($openedFromSaga, saga: viewModel.saga)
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

#if DEBUG
#Preview("Smoke") {
    NavigationStack {
        AwaitedEditionScreen(edition: .preview, client: .preview, coverClient: .preview, influencers: .preview)
    }
}
#endif

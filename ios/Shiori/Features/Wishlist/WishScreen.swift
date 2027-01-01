import SwiftUI

/// A book wished for, connected: opened from the pile's wishlist rail.
/// Describes it as it opens; once added or taken off the list, the page
/// closes on the list that no longer holds it.
struct WishScreen: View {
    private let coverClient: ReleaseCoverClient
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var editsRecommendation = false
    @State private var openedRecommender: Recommender?
    @State private var portrait: RecommenderPortrait
    @State private var viewModel: WishViewModel
    @Environment(KnownPeople.self) private var known: KnownPeople?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    init(
        wish: Wish,
        client: WishlistClient = .live,
        discover: DiscoverClient = .live,
        coverClient: ReleaseCoverClient = .live,
        influencers: InfluencersClient = .live
    ) {
        self.coverClient = coverClient
        _portrait = State(initialValue: RecommenderPortrait(client: influencers))
        _viewModel = State(initialValue: WishViewModel(wish: wish, client: client, discover: discover))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        coverClient = page.coverClient
        _portrait = State(initialValue: page.portrait)
        _viewModel = State(initialValue: page.viewModel)
    }

    var body: some View {
        WishPage(
            wish: viewModel.wish,
            shown: viewModel.shown,
            store: viewModel.store,
            isDescribing: viewModel.isDescribing,
            showsClose: closing.showsCloseButton,
            onClose: dismiss,
            onAdd: { status, hidden in if await viewModel.add(status: status, hidden: hidden) { dismiss() } },
            onKnow: { if await viewModel.know($0) { dismiss() } },
            onRemove: { if await viewModel.remove() { dismiss() } },
            onChooseCover: { choosesCover = true },
            onEditRecommendation: { editsRecommendation = true },
            sagaVolumes: viewModel.saga.volumes(drawing: viewModel.shown),
            isCataloguingSaga: viewModel.saga.isCataloguing,
            sagaCurrentId: viewModel.saga.currentId,
            onOpenSaga: { openedFromSaga = viewModel.saga.destination.map { .saga($0) } },
            onOpenSagaVolume: { openedFromSaga = .volume($0) },
            onOpenSagaLacking: { openedFromSaga = .lacking($0) },
            recommenderAvatar: known?.avatar(of: viewModel.wish.recommendedBy),
            recommenderPortrait: portrait.url,
            onOpenRecommender: { openedRecommender = $0.resolved(among: Recommender.friendsKept) }
        )
        .putsAway("wish-\(viewModel.wish.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
        .opensRecommender($openedRecommender, portrait: portrait)
        .task(id: viewModel.wish.recommender) {
            known?.recognize([viewModel.wish.recommendedBy])
            await portrait.load(name: viewModel.wish.recommender?.accountName)
        }
        .sheet(isPresented: $editsRecommendation) {
            RecommendationSheet(current: viewModel.wish.recommendation, onSave: viewModel.setRecommendation)
        }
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
        WishScreen(wish: Wish.previews[0], client: .preview, discover: .preview, coverClient: .preview, influencers: .preview)
    }
}
#endif

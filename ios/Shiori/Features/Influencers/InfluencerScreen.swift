import SwiftUI

/// An influencer's page, connected: `InfluencerViewModel` loads it, this
/// screen holds the bar, the sheets and the pushes, and `InfluencerDetailPage`
/// draws it. The bar carries the heart and, for an account the reader scanned
/// a post of, the "…" menu correcting it, as a narrator's does.
struct InfluencerScreen: View {
    @Environment(\.openURL) private var openURL
    /// Whose picture the wishlist's « Conseillés » draws again.
    @Environment(KnownPeople.self) private var known: KnownPeople?
    /// The form correcting the account's biography and handles.
    @State private var isEditing = false
    /// The sheet giving the account another picture.
    @State private var isPickingPortrait = false
    @State private var viewModel: InfluencerViewModel
    @State private var selectedBook: Book?
    @State private var destination: LibraryDestination?
    @State private var quick: BookQuickRequest?
    @State private var wishlistAction: WishlistEntryAction?
    private let library: LibraryClient

    init(name: String, client: InfluencersClient = .live, library: LibraryClient = .live) {
        self.library = library
        _viewModel = State(initialValue: InfluencerViewModel(name: name, client: client))
    }

    var body: some View {
        InfluencerDetailPage(
            name: viewModel.name,
            page: viewModel.page,
            isLoading: viewModel.isLoading,
            errorMessage: viewModel.errorMessage
        ) { action in
            switch action {
            case let .openBook(book): selectedBook = book
            case let .menu(book, action): quick = BookQuickRequest(book: book, action: action)
            case let .wishlist(action): wishlistAction = action
            case let .openLink(link): openURL(link.url)
            case .refresh: await viewModel.load()
            }
        }
        .task {
            await viewModel.load()
            await viewModel.buildCatalogueIfAwaiting()
        }
        // A page loaded without a picture says so too: only one not loaded says nothing.
        .onChange(of: viewModel.page.map(\.avatarURL)) { _, shown in
            if let shown { known?.keepPicture(shown, of: viewModel.name) }
        }
        .generatingPill(viewModel.isCataloguing)
        .pushesDetail(item: $selectedBook) { book in
            BookScreen(
                book: book,
                onChanged: { _ in Task { await viewModel.load() } },
                onDeleted: { _ in Task { await viewModel.load() } }
            )
        }
        .pushesDetail(item: $destination) { LibraryDestinationScreen(destination: $0, client: library) }
        .performsBookQuickActions($quick, client: library) { destination = $0 }
        .performsWishlistActions($wishlistAction)
        // A cover picked on a page opened from here is drawn on the way back.
        .reloadsOnWideChange { await viewModel.load() }
        .reloadsOnNotice(.shioriWishlistDidChange) { await viewModel.load() }
        .reloadsOnNotice(.shioriAwaitedEditionsDidChange) { await viewModel.load() }
        .toolbar {
            if let page = viewModel.page {
                ToolbarItem(placement: .primaryAction) {
                    AsyncToolbarButton(
                        title: viewModel.isFavorite ? "Retirer des préférés" : "Préféré",
                        systemImage: viewModel.isFavorite ? "heart.fill" : "heart",
                        gesture: .beat,
                        showsRing: false
                    ) {
                        await viewModel.toggleFavorite()
                    }
                    .accessibilityIdentifier("influencer-favorite")
                }
                // Only an account the reader scanned a post of: a name typed
                // by hand is corrected on the book.
                if page.isCorrectable {
                    ToolbarItem(placement: .primaryAction) {
                        PersonActionsMenu { action in
                            switch action {
                            case .edit: isEditing = true
                            case .portrait: isPickingPortrait = true
                            }
                        }
                    }
                }
            }
        }
        .sheet(isPresented: $isEditing) {
            if let page = viewModel.page {
                InfluencerEditSheet(biography: page.biography, accounts: page.accounts) { correction in
                    await viewModel.correct(correction)
                }
            }
        }
        .sheet(isPresented: $isPickingPortrait) {
            PortraitPickerSheet(
                initials: viewModel.page?.initial ?? "",
                choices: viewModel.portraitChoices,
                loadFailed: viewModel.portraitChoicesFailed
            ) { choice in
                await viewModel.correct(InfluencerCorrection(avatarURL: choice.url))
            }
            .task { await viewModel.loadPortraitChoices() }
        }
        .alert(
            "Action impossible",
            isPresented: .init(
                get: { viewModel.errorMessage != nil && viewModel.page != nil },
                set: { if !$0 { viewModel.errorMessage = nil } }
            )
        ) {
            Button("OK", role: .cancel) { viewModel.errorMessage = nil }
        } message: {
            Text(viewModel.errorMessage ?? "")
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerScreen(name: "@lecturesdelea", client: .preview)
    }
}
#endif

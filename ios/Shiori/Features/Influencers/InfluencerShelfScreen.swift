import SwiftUI

/// The Library's list of influencers, connected as the authors' and the
/// narrators' are: `InfluencerListViewModel` loads the accounts in the order
/// the pills chose, this screen pushes an account or a book and carries out
/// the long press.
struct InfluencerShelfScreen: View {
    var client: InfluencersClient = .live
    var library: LibraryClient = .live

    @State private var viewModel: InfluencerListViewModel
    @State private var destination: LibraryDestination?
    @State private var quick: BookQuickRequest?
    @State private var wishlistAction: WishlistEntryAction?

    init(client: InfluencersClient = .live, library: LibraryClient = .live) {
        self.client = client
        self.library = library
        _viewModel = State(initialValue: InfluencerListViewModel(client: client))
    }

    var body: some View {
        InfluencerShelfPage(
            influencers: viewModel.people,
            order: viewModel.order,
            isLoading: viewModel.isLoading,
            errorMessage: viewModel.errorMessage
        ) { action in
            switch action {
            case let .shelf(.openPerson(influencer)):
                destination = .influencer(InfluencerDestination(name: influencer.handle))
            case let .shelf(.openBook(book)): destination = .book(book)
            case let .shelf(.order(order)): Task { await viewModel.show(order) }
            case let .shelf(.menu(book, action)): quick = BookQuickRequest(book: book, action: action)
            case let .shelf(.reached(id)): viewModel.prefetchIfNeeded(for: id)
            case .shelf(.loadMore): Task { await viewModel.loadMore() }
            case .shelf(.refresh): Task { await viewModel.load() }
            case let .wishlist(action): wishlistAction = action
            }
        }
        .scrollAwayBar(String(localized: "Influenceurs"))
        .pushesDetail(item: $destination) { LibraryDestinationScreen(destination: $0, client: library) }
        .performsBookQuickActions($quick, client: library) { destination = $0 }
        .performsWishlistActions($wishlistAction)
        .task { await viewModel.loadOnAppear() }
        .reloadsOnDataChange { await viewModel.load() }
        .reloadsOnNotice(.shioriWishlistDidChange) { await viewModel.load() }
        .reloadsOnNotice(.shioriAwaitedEditionsDidChange) { await viewModel.load() }
        .reloadsOnNotice(.shioriPortraitFound) { await viewModel.load() }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerShelfScreen(client: .preview, library: .preview)
    }
}
#endif

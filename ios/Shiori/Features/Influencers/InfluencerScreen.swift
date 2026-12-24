import SwiftUI

/// An influencer's page, connected: `InfluencerViewModel` loads it, this
/// screen holds the pushes, and `InfluencerDetailPage` draws it.
struct InfluencerScreen: View {
    @Environment(\.openURL) private var openURL
    @State private var viewModel: InfluencerViewModel
    @State private var selectedBook: Book?
    @State private var destination: LibraryDestination?
    @State private var quick: BookQuickRequest?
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
            case let .openLink(link): openURL(link.url)
            case .refresh: await viewModel.load()
            }
        }
        .task {
            await viewModel.load()
            await viewModel.buildCatalogueIfAwaiting()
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
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerScreen(name: "@lecturesdelea", client: .preview)
    }
}
#endif

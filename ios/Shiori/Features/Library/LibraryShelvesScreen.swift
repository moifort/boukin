import SwiftUI

/// The Library tab's entry screen, connected. Owns the view model, the search
/// sheet and what a tap or a long press opens.
///
/// It roots the tab: what it opens is pushed over it on a phone and set
/// beside it on an unfolded iPhone Duo.
struct LibraryShelvesScreen: View {
    /// A view another tab asked the Library to open, taken and cleared as soon
    /// as the entry screen shows it.
    var request: Binding<LibraryRequest?>?
    /// The same for the series: the home's "Séries en cours".
    var seriesRequest: Binding<SeriesRequest?>?
    /// Told the lists the whole library offers: an iPad's sidebar draws them.
    var onLists: (([LibraryList]) -> Void)?
    /// Told the list the tab stands on, nil once it is back on its own page: the
    /// sidebar selects its row.
    var onStandsOn: ((LibraryList?) -> Void)?
    /// Grows when the tab is chosen again while it stands on a list.
    var leavesList = 0
    var client: LibraryClient = .live

    @Environment(\.playerPillPlacement) private var placement
    @State private var viewModel: LibraryShelvesViewModel
    @State private var destination: LibraryDestination?
    /// Grows when a request from elsewhere finds a page already open: the tab
    /// starts on a fresh stack. Its page swapped in place would open under
    /// whatever was left pushed over the last one.
    @State private var visit = 0
    /// The list asked for from outside the tab. While an iPad's sidebar stands
    /// beside the page, it is a page of the sidebar, not one of the library's:
    /// nothing is under it to go back to.
    @State private var standsOn: LibraryList?
    @State private var quick: BookQuickRequest?
    /// The list whose message the share sheet shows.
    @State private var sharing: ShareList?

    init(
        request: Binding<LibraryRequest?>? = nil,
        seriesRequest: Binding<SeriesRequest?>? = nil,
        onLists: (([LibraryList]) -> Void)? = nil,
        onStandsOn: ((LibraryList?) -> Void)? = nil,
        leavesList: Int = 0,
        client: LibraryClient = .live
    ) {
        self.request = request
        self.seriesRequest = seriesRequest
        self.onLists = onLists
        self.onStandsOn = onStandsOn
        self.leavesList = leavesList
        self.client = client
        _viewModel = State(initialValue: LibraryShelvesViewModel(client: client))
    }

    var body: some View {
        DetailSplit(item: $destination) {
            page
                .pushesPlayerBook()
        } detail: { opened in
            LibraryDestinationScreen(destination: opened, client: client)
                .navigationBarBackButtonHidden(listStandsAlone)
                .environment(\.standsWithoutBack, listStandsAlone)
        }
        .id(visit)
        .onChange(of: viewModel.lists, initial: true) { onLists?(viewModel.lists) }
        .onChange(of: destination == nil) { if destination == nil { standsOn = nil } }
        .onChange(of: leavesList) { open(nil) }
        .onChange(of: standsOn) { onStandsOn?(standsOn) }
        .onChange(of: request?.wrappedValue, initial: true) { takeRequest() }
        .onChange(of: seriesRequest?.wrappedValue, initial: true) { takeSeriesRequest() }
    }

    /// A list the sidebar opened, while it stands beside: its row leads out of it.
    private var listStandsAlone: Bool { standsOn != nil && placement?.isSidebarBeside == true }

    private var page: some View {
        LibraryShelvesPage(
            shelves: viewModel.shelves,
            formats: viewModel.formats,
            selectedFormat: viewModel.view.format,
            shownFilter: viewModel.shownView.cacheKey,
            isSwitching: viewModel.isSwitching,
            isLoading: viewModel.isLoading,
            errorMessage: viewModel.errorMessage
        ) { action in
            switch action {
            case let .openBook(book): destination = .book(book)
            case let .openShelf(shelf):
                destination = .shelf(shelf, viewModel.view, formats: viewModel.formats, genres: shelvesGenres)
            case .openSeriesShelf: destination = .seriesShelf()
            case let .openSeries(series): destination = .series(series.seriesId, opening: SeriesOpening(series))
            case .openAuthors: destination = .authors()
            case let .openAuthor(author): destination = .author(AuthorDestination(author))
            case .openNarrators: destination = .narrators()
            case let .openNarrator(narrator):
                destination = .narrator(NarratorDestination(key: narrator.key, name: narrator.name))
            case .openInfluencers: destination = .influencers
            case .openWishlist: destination = .wishlist
            // A genre tile opens "Livres" on its genre, its pill chosen.
            case let .openGenre(genre):
                var view = viewModel.view
                view.genre = genre
                destination = .shelf(.all, view, formats: viewModel.formats, genres: shelvesGenres)
            case let .share(list): sharing = list
            case let .selectFormat(format): Task { await viewModel.select(format: format) }
            case let .menu(book, action): quick = BookQuickRequest(book: book, action: action)
            case .refresh: Task { await viewModel.load() }
            }
        }
        .performsBookQuickActions($quick, client: client) { destination = $0 }
        .sheet(item: $sharing) { list in
            ShareListScreen(list: list, client: ShareListClient(library: client, wishlist: .live))
        }
        .task { await viewModel.loadOnAppear() }
        // A book added, finished, hearted or taken out: the rails are asked
        // again, in one request (deferred while another tab is in front).
        .reloadsOnDataChange { await viewModel.load() }
        // "Idées cadeaux" counts the wishes and the editions out.
        .reloadsOnNotice(.shioriWishlistDidChange) { await viewModel.load() }
        .reloadsOnNotice(.shioriAwaitedEditionsDidChange) { await viewModel.load() }
    }

    /// The genres of the tiles, in their order: the pills of "Livres".
    private var shelvesGenres: [BookGenre] { viewModel.shelves.genres.map(\.genre) }

    private func takeSeriesRequest() {
        guard let seriesRequest, let asked = seriesRequest.wrappedValue else { return }
        seriesRequest.wrappedValue = nil
        open(.seriesShelf(asked.state == .inProgress ? .inProgress : .all))
    }

    private func takeRequest() {
        guard let request, let asked = request.wrappedValue else { return }
        request.wrappedValue = nil
        open(LibraryDestination(asked))
    }

    /// What another tab asked for, on a fresh stack when a page is open. A list
    /// chosen in the sidebar beside the page takes its place, pushed over nothing.
    private func open(_ asked: LibraryDestination?) {
        let list = asked.flatMap(LibraryList.init)
        if destination != nil || (list != nil && placement?.isSidebarBeside == true) { visit += 1 }
        destination = asked
        standsOn = list
    }
}

#if DEBUG
#Preview {
    LibraryShelvesScreen(client: .preview)
}
#endif

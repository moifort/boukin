import SwiftUI

extension Wishlist {
    /// The formats the list holds, in the shelves' order.
    var formats: [BookFormat] {
        let held = Set(entries.map(\.cover.format))
        return BookFormat.allCases.filter(held.contains)
    }
}

/// The wishlist's "Livres", connected: the list the wishlist screen loaded,
/// narrowed here by whether a book can be had, genre and way in; a cover
/// opens its page. Given a saga, it shows that saga's books alone, without
/// filters.
struct WishlistBooksScreen: View {
    let viewModel: WishlistViewModel
    var series: String?

    @State private var genre: BookGenre?
    @State private var source: WishlistSource?
    @State private var availability: WishlistAvailability?
    @State private var order: WishlistOrder = .added

    /// A section's header opens it narrowed to what that section holds, and
    /// to the genre the list's pills hold.
    init(
        viewModel: WishlistViewModel, series: String? = nil, genre: BookGenre? = nil,
        availability: WishlistAvailability? = nil, order: WishlistOrder = .added
    ) {
        self.viewModel = viewModel
        self.series = series
        _availability = State(initialValue: series == nil ? availability : nil)
        _order = State(initialValue: series == nil ? order : .added)
        _genre = State(initialValue: series == nil ? genre : nil)
    }
    @State private var openedEdition: AwaitedEdition?
    @State private var openedRecommender: Recommender?
    @State private var portrait = RecommenderPortrait()
    @State private var openedWish: Wish?

    private var base: Wishlist {
        series.map { viewModel.wishlist.narrowed(series: $0) } ?? viewModel.wishlist
    }

    /// The pills: the genres left once the other filters are picked.
    private func genres(in filtered: Wishlist) -> [BookGenre] {
        series == nil ? filtered.genres.pills(picked: genre) : []
    }

    var body: some View {
        let base = self.base
        let filtered = base.narrowed(source: source).narrowed(availability: availability)
        WishlistBooksPage(
            title: series ?? String(localized: "Livres"),
            months: filtered.narrowed(format: nil, genre: genre).sections(by: order),
            genres: genres(in: filtered),
            selectedGenre: genre,
            sources: series == nil ? base.sources : [],
            selectedSource: source,
            // "Conseillé par" while the list holds a book someone recommended.
            orders: series == nil && !base.recommended.isEmpty ? WishlistOrder.allCases : [],
            selectedOrder: order,
            availability: availability,
            // Offered while something cannot be had yet, or it is on.
            offersAvailable: series == nil
                && (availability == .available || base.awaited.contains { $0.availability != .available }),
            sharesGiftIdeas: series == nil && base.hasGiftIdeas,
            // An empty list says how it fills, not that a filter kept nothing.
            emptyMessage: base.entries.isEmpty && !viewModel.isLoading
                ? String(localized: "Les livres que vous voulez lire apparaîtront ici.") : nil,
            isLoading: viewModel.isLoading
        ) { action in
            switch action {
            case let .open(.wish(wish)): openedWish = wish
            case let .open(.edition(edition)): openedEdition = edition
            case let .drop(.wish(wish)): Task { await viewModel.remove(wish) }
            case let .drop(.edition(edition)): Task { await viewModel.stopAwaiting(edition) }
            case let .selectGenre(genre): withAnimation(.smooth) { self.genre = genre }
            case let .selectSource(source): withAnimation(.smooth) { self.source = source; dropGenreLeftOut() }
            case let .selectOrder(order): withAnimation(.smooth) { self.order = order }
            case let .selectAvailability(picked):
                withAnimation(.smooth) { availability = picked; dropGenreLeftOut() }
            case let .openAccount(name): openedRecommender = .named(name, among: Recommender.friendsKept)
            case .refresh: Task { await viewModel.load() }
            }
        }
        // Three pages are titled « Livres »: the list they belong to, under
        // it, in the bar the pile's « Livres » draws.
        .scrollAwayBar(series ?? String(localized: "Livres"), subtitle: String(localized: "Liste d'envies"))
        .pushesDetail(item: $openedWish) { WishScreen(wish: $0) }
        .pushesDetail(item: $openedEdition) { AwaitedEditionScreen(edition: $0) }
        .opensRecommender($openedRecommender, portrait: portrait)
        // Opened from a section, the list's genre may hold nothing of it.
        .onAppear { dropGenreLeftOut() }
        // Its last book taken off, here or on the page it opened.
        .onChange(of: viewModel.wishlist) { withAnimation(.smooth) { dropGenreLeftOut() } }
    }

    /// A genre the new filters leave no book in lets go, as the list's does.
    private func dropGenreLeftOut() {
        let filtered = base.narrowed(source: source).narrowed(availability: availability)
        if let genre, !filtered.genres.contains(genre) { self.genre = nil }
    }
}

/// The wishlist's "Séries", connected: a saga opens its books.
struct WishlistSeriesScreen: View {
    let viewModel: WishlistViewModel

    @State private var genre: BookGenre?
    @State private var format: BookFormat?
    @State private var opened: WishlistSeries?

    /// Opened from the list, narrowed to the genre its pills hold.
    init(viewModel: WishlistViewModel, genre: BookGenre? = nil) {
        self.viewModel = viewModel
        _genre = State(initialValue: genre)
    }

    private var genres: [BookGenre] {
        viewModel.wishlist.narrowed(format: format, genre: nil).genres.pills(picked: genre)
    }

    var body: some View {
        WishlistSeriesPage(
            series: viewModel.wishlist.narrowed(format: format, genre: genre).series,
            genres: genres,
            selectedGenre: genre,
            formats: viewModel.wishlist.formats,
            selectedFormat: format,
            isLoading: viewModel.isLoading
        ) { action in
            switch action {
            case let .open(saga): opened = saga
            case let .selectGenre(genre): withAnimation(.smooth) { self.genre = genre }
            case let .selectFormat(format):
                withAnimation(.smooth) {
                    self.format = format
                    if let genre, !genres.contains(genre) { self.genre = nil }
                }
            case .refresh: Task { await viewModel.load() }
            }
        }
        // The list it belongs to under the title, as its « Livres » says it.
        .scrollAwayBar(String(localized: "Séries"), subtitle: String(localized: "Liste d'envies"))
        .pushesDetail(item: $opened) { saga in
            WishlistBooksScreen(viewModel: viewModel, series: saga.name)
        }
    }
}

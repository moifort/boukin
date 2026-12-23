import SwiftUI

/// Everything the wishlist's "Livres" page can ask for.
enum WishlistBooksAction {
    case open(WishlistEntry)
    /// "Retirer", from a cover's long press.
    case drop(WishlistEntry)
    case selectGenre(BookGenre?)
    case selectSource(WishlistSource?)
    /// "Trier par", in the toolbar's menu.
    case selectOrder(WishlistOrder)
    /// A section's title under "Conseillé par": the account's page.
    case openAccount(String)
    /// "Disponibles", the pill after "Tout": what can be had now alone.
    case selectAvailable(Bool)
    /// Pulled down: the wishlist asked again, as every other list.
    case refresh
}

/// The wishlist's "Livres", as the library's: the covers alone, five by row,
/// edge to edge, under the month each came onto the list. Every cover says at
/// its foot what the rail of its way in says, an edition announced its day; one
/// not to be had yet is greyed. The pills narrow it to what can be had now and
/// to a genre; the toolbar's menu sorts it — by month added, or under whoever
/// recommended each book — and narrows it to a way in. A saga's own page draws it bare,
/// without either.
struct WishlistBooksPage: View {
    let title: String
    let months: [WishlistMonth]
    var genres: [BookGenre] = []
    var selectedGenre: BookGenre?
    var sources: [WishlistSource] = []
    var selectedSource: WishlistSource?
    /// The orders the menu offers; one alone offers no "Trier par".
    var orders: [WishlistOrder] = []
    var selectedOrder: WishlistOrder = .added
    /// The "Disponibles" pill; nil offers none, as on a saga's page or a list
    /// with nothing to wait for.
    var available: Bool?
    /// "Partager" beside the filter; a saga's page offers none.
    var sharesLists = true
    /// "Retirer" on a cover's long press; a friend's list offers none.
    var dropsWishes = true
    /// What the page says with nothing to show; nil says no filter matches.
    var emptyMessage: String?
    /// While the wishlist loads: the pull to refresh holds until it is in,
    /// and a list with nothing yet shows a spinner, never its empty state.
    var isLoading = false
    /// Why a list with nothing yet could not be read; its retry is a refresh.
    var errorMessage: String?
    let onAction: (WishlistBooksAction) -> Void

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 2), count: 5)

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if genres.count > 1 || available != nil {
                    FilterPills(
                        pills: genres.count > 1
                            ? genres.map { FilterPills.Pill(id: $0.rawValue, label: $0.label) } : [],
                        selected: selectedGenre?.rawValue,
                        onSelect: { onAction(.selectGenre($0.flatMap(BookGenre.init(rawValue:)))) },
                        toggle: available.map { FilterPills.Switch(label: String(localized: "Disponibles"), isOn: $0) },
                        onToggle: { onAction(.selectAvailable($0)) }
                    )
                    .padding(.bottom, 8)
                }
                ForEach(months) { month in
                    sectionTitle(month)
                        .padding(.horizontal, 20)
                        .padding(.top, 14)
                        .padding(.bottom, 8)
                        .accessibilityAddTraits(.isHeader)
                        .transition(.opacity)
                    LazyVGrid(columns: columns, spacing: 2) {
                        ForEach(month.entries) { entry in
                            let foot = month.rail.map { entry.foot(in: $0) } ?? entry.mosaicFoot
                            Button { onAction(.open(entry)) } label: { cell(entry, foot: foot) }
                                .buttonStyle(.plain)
                                .accessibilityElement(children: .ignore)
                                .accessibilityLabel(Text(accessibilityLabel(of: entry, foot: foot)))
                                .accessibilityAddTraits(.isButton)
                                .accessibilityIdentifier("wishlist-book")
                                .wishContextMenu(entry.cover, onDrop: dropsWishes ? { onAction(.drop(entry)) } : nil)
                                .transition(.homeCard)
                        }
                    }
                }
            }
            .padding(.bottom, 32)
            .animation(.smooth, value: months)
            .animation(.smooth, value: selectedGenre)
            .animation(.smooth, value: available)
            .animation(.smooth, value: selectedOrder)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(title)
        .refreshable(until: isLoading) { onAction(.refresh) }
        .toolbar {
            if sharesLists {
                ToolbarItem(placement: .primaryAction) { ShareListsButton() }
                ToolbarSpacer(.fixed, placement: .primaryAction)
            }
            filterMenu
        }
        .overlay {
            if months.isEmpty, isLoading {
                ProgressView()
            } else if months.isEmpty, let errorMessage {
                EmptyState.failure("Liste d'envies indisponible", message: errorMessage) { onAction(.refresh) }
            } else if months.isEmpty {
                if let emptyMessage {
                    EmptyState(systemImage: "bookmark", title: "Aucune envie", verbatim: emptyMessage)
                } else {
                    EmptyState(systemImage: "bookmark", title: "Aucune envie", message: "Aucun livre ne correspond à ces filtres.")
                }
            }
        }
    }

    /// One cover, as the library's mosaic draws it, its way in's word at its
    /// foot; an edition not to be had yet in black and white and dimmed, as a
    /// volume a series lacks.
    /// A section's title: the month, the recommender; an account met on a
    /// screenshot opens its page, a chevron after its name.
    @ViewBuilder private func sectionTitle(_ month: WishlistMonth) -> some View {
        if let account = month.account {
            Button { onAction(.openAccount(account)) } label: {
                HStack(spacing: 4) {
                    Text(month.title)
                    Image(systemName: "chevron.forward")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.secondary)
                }
                .font(.subheadline.weight(.semibold))
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("wishlist-account")
        } else {
            Text(month.title)
                .font(.subheadline.weight(.semibold))
        }
    }

    private func cell(_ entry: WishlistEntry, foot: WishlistFoot) -> some View {
        GeometryReader { proxy in
            BookCover(book: entry.cover, width: proxy.size.width, showsFormatBadge: false, cornerRadius: 0)
                .saturation(entry.isUnavailable ? 0 : 1)
                .overlay { if entry.isUnavailable { Color.black.opacity(PosterLabel.setAsideDimming) } }
        }
        .aspectRatio(2 / 3, contentMode: .fit)
        .overlay(alignment: .bottom) {
            CoverFoot(text: foot.text)
        }
        .clipped()
        .contentShape(.rect)
    }

    private func accessibilityLabel(of entry: WishlistEntry, foot: WishlistFoot) -> String {
        // The grey is read out too: "Indisponible", then what the foot says,
        // then where it came from, which a genre at the foot leaves unsaid.
        var parts = [entry.cover.title]
        if case let .edition(edition) = entry, let state = edition.wishlistCaption { parts.append(state) }
        let source: String = if case let .wish(wish) = entry { wish.sourceCaption } else { entry.source.caption() }
        for part in [foot.text, source] where !parts.contains(part) { parts.append(part) }
        return parts.joined(separator: ", ")
    }

    /// The order and the way in: the pills hold what can be had and the
    /// genres. Only what the list holds is offered; a single order and a
    /// single way in offer no menu.
    @ToolbarContentBuilder private var filterMenu: some ToolbarContent {
        if sources.count > 1 || orders.count > 1 {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    if orders.count > 1 {
                        Section("Trier par") {
                            ForEach(orders) { order in
                                choice(order.label, isOn: selectedOrder == order) { onAction(.selectOrder(order)) }
                            }
                        }
                    }
                    if sources.count > 1 {
                        Section("Provenance") {
                            choice(String(localized: "Toutes"), isOn: selectedSource == nil) { onAction(.selectSource(nil)) }
                            ForEach(sources) { source in
                                choice(source.label, isOn: selectedSource == source) { onAction(.selectSource(source)) }
                            }
                        }
                    }
                } label: {
                    ShelfFilterLabel(
                        symbol: "line.3.horizontal.decrease",
                        title: selectedSource?.label ?? String(localized: "Tout")
                    )
                }
                .accessibilityIdentifier("wishlist-books-filter")
            }
        }
    }

    /// One line of the menu, ticked when it is the one picked.
    private func choice(_ title: String, isOn: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            if isOn { Label(title, systemImage: "checkmark") } else { Text(title) }
        }
    }
}

#Preview {
    NavigationStack {
        WishlistBooksPage(
            title: "Livres",
            months: Wishlist.preview.months(),
            genres: Wishlist.preview.genres,
            sources: Wishlist.preview.sources,
            available: false
        ) { _ in }
    }
    .environment(\.colorScheme, .dark)
}

#Preview("Conseillé par") {
    NavigationStack {
        WishlistBooksPage(
            title: "Livres",
            months: Wishlist.preview.recommenders(),
            genres: Wishlist.preview.genres,
            sources: Wishlist.preview.sources,
            orders: WishlistOrder.allCases,
            selectedOrder: .recommender,
            available: false
        ) { _ in }
    }
    .environment(\.colorScheme, .dark)
}

#Preview("Disponibles, une seule provenance") {
    NavigationStack {
        WishlistBooksPage(
            title: "Livres",
            months: Wishlist.preview.narrowed(available: true).months(),
            genres: Wishlist.preview.narrowed(available: true).genres,
            available: true
        ) { _ in }
    }
    .environment(\.colorScheme, .dark)
}

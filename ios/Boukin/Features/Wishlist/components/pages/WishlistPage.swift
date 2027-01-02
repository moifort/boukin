import SwiftUI

/// Everything the wishlist's page can ask for.
enum WishlistAction {
    case openEdition(AwaitedEdition)
    case openWish(Wish)
    /// "Retirer", from a cover's long press: off the list.
    case dropWish(Wish)
    case dropEdition(AwaitedEdition)
    case selectGenre(BookGenre?)
    /// "Livres", narrowed to what a section's header holds.
    case openBooks(WishlistAvailability?)
    /// "Livres" sorted by "Conseillé par", from "Conseillés".
    case openRecommended
    case openSeries
    case refresh
}

/// "Liste d'envies", cut by whether a book can be had, so each sits in one
/// section alone: what is out or was wished for, the one the reader could have
/// last first; what is announced under its day, the soonest first; what is not
/// out, greyed, the latest added first. Between them "Conseillés" lists again
/// what someone recommended, a friend or the account a screenshot was scanned
/// from, each under its recommender. Where a book came from is a filter of
/// "Livres". The pills narrow every section to a genre; a book with none shows
/// under "Tout" alone. A section with nothing in it is not drawn.
struct WishlistPage: View {
    let wishlist: Wishlist
    var genres: [BookGenre] = []
    var selectedGenre: BookGenre?
    let isLoading: Bool
    let errorMessage: String?
    var now: Date = .now
    /// Whether the list holds a saga: the "Séries" row only then.
    var hasSeries = true
    /// "Idées cadeaux" sent from the bar, once the whole list, whatever its
    /// pill, holds a book a friend can buy.
    var sharesGiftIdeas = false
    let onAction: (WishlistAction) -> Void

    /// Whose face goes on the covers of "Conseillés".
    @Environment(KnownPeople.self) private var known: KnownPeople?
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// One cover a saga, for the card that opens « Séries ».
    private var seriesCovers: [Book] {
        var seen: Set<String> = []
        return wishlist.entries.filter { entry in
            guard let name = entry.seriesName else { return false }
            return seen.insert(name).inserted
        }.map(\.cover)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                if !wishlist.isEmpty || selectedGenre != nil {
                    // As the library and a friend's page open their lists.
                    if TabSelection.standAtTop(in: sizeClass) {
                        ShelfEntryCards(
                            books: .init(covers: wishlist.entries.map(\.cover), identifier: "wishlist-books") {
                                onAction(.openBooks(nil))
                            },
                            series: hasSeries ? .init(covers: seriesCovers, identifier: "wishlist-series") {
                                onAction(.openSeries)
                            } : nil
                        )
                        .padding(.horizontal, 20)
                    } else {
                        LinkRowGrid {
                            LibraryLinkRow(symbol: "book.pages", title: String(localized: "Livres")) {
                                onAction(.openBooks(nil))
                            }
                            .accessibilityIdentifier("wishlist-books")
                            if hasSeries {
                                LibraryLinkRow(symbol: "square.stack", title: String(localized: "Séries")) {
                                    onAction(.openSeries)
                                }
                                .accessibilityIdentifier("wishlist-series")
                            }
                        }
                        .padding(.horizontal, 20)
                        .padding(.bottom, -12)
                    }
                }
                if !genres.isEmpty {
                    FilterPills(
                        pills: genres.map { FilterPills.Pill(id: $0.rawValue, label: $0.label) },
                        selected: selectedGenre?.rawValue
                    ) { onAction(.selectGenre($0.flatMap(BookGenre.init(rawValue:)))) }
                }
                section(.available)
                section(.dated)
                rail(
                    "Conseillés", wishlist.recommendedRail.map { item($0, in: .recommended) },
                    id: "recommended", opens: .openRecommended
                )
                section(.undated)
            }
            // Full width even with every section empty, so the empty state
            // laid over the page is not squeezed into a zero-wide column.
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 4)
            .padding(.bottom, 32)
            .animation(.smooth, value: selectedGenre)
            .animation(.smooth, value: wishlist)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Liste d'envies")
        .toolbar {
            if sharesGiftIdeas {
                ToolbarItem(placement: .primaryAction) { ShareListButton(list: .wishlist) }
            }
        }
        .refreshable(until: isLoading) { onAction(.refresh) }
        .overlay { emptyState }
        .onChange(of: wishlist.recommended.map(\.recommendedBy), initial: true) { _, names in
            known?.recognize(names)
        }
    }

    /// What can be had, what is announced or what is not out; its header
    /// opens "Livres" narrowed to it.
    private func section(_ availability: WishlistAvailability) -> some View {
        rail(
            LocalizedStringKey(availability.label), wishlist.rail(availability).map { item($0, in: .availability(availability)) },
            id: availability.rawValue, opens: .openBooks(availability)
        )
    }

    /// A cover with what its rail wants at its foot: since when it can be had
    /// or was added, its genre, or an edition's release day. One not to be had
    /// yet is greyed, and VoiceOver says so.
    private func item(_ entry: WishlistEntry, in rail: WishlistRail) -> PosterRow.Item {
        PosterRow.Item(
            entry, in: rail, now: now,
            recommenderAvatar: rail == .recommended ? known?.pillFace(of: entry.recommendedBy) : nil
        ) { action in
            switch action {
            case let .openWish(wish): onAction(.openWish(wish))
            case let .openEdition(edition): onAction(.openEdition(edition))
            case let .dropWish(wish): onAction(.dropWish(wish))
            case let .dropEdition(edition): onAction(.dropEdition(edition))
            }
        }
    }

    @ViewBuilder
    private func rail(
        _ title: LocalizedStringKey, _ items: [PosterRow.Item], id: String, opens action: WishlistAction
    ) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                RowHeader(title: title, style: .inline) { onAction(action) }
                    .padding(.horizontal, 20)
                PosterRow(items: items) { _ in }
                    .contentMargins(.horizontal, 20, for: .scrollContent)
            }
            .transition(.opacity)
            .accessibilityIdentifier("wishlist-section-\(id)")
        }
    }

    @ViewBuilder private var emptyState: some View {
        if wishlist.isEmpty {
            if isLoading {
                ProgressView()
            } else if let errorMessage {
                EmptyState.failure("Liste d'envies indisponible", message: errorMessage) { onAction(.refresh) }
            } else {
                EmptyState(
                    systemImage: "bookmark",
                    title: "Aucune envie",
                    message: "Ajoutez-y un livre depuis Découvrir ou chez un ami, ou guettez sa traduction."
                )
            }
        }
    }
}

#if DEBUG
#Preview("Filled") {
    NavigationStack {
        WishlistPage(
            wishlist: .preview,
            genres: Wishlist.preview.genres,
            isLoading: false,
            errorMessage: nil
        ) { _ in }
    }
    .environment(KnownPeople.preview())
    .environment(\.colorScheme, .dark)
}
#endif

#Preview("Empty") {
    NavigationStack {
        WishlistPage(wishlist: Wishlist(), isLoading: false, errorMessage: nil) { _ in }
    }
}

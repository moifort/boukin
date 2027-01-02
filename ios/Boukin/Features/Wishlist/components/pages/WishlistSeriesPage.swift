import SwiftUI

/// Everything the wishlist's "Séries" page can ask for.
enum WishlistSeriesAction {
    case open(WishlistSeries)
    case selectGenre(BookGenre?)
    case selectFormat(BookFormat?)
    /// Pulled down: the wishlist asked again, as every other list.
    case refresh
}

/// The wishlist's "Séries": a card per saga, two by row, as a friend's
/// "Séries" draws them, saying how many of its books are wished for. The
/// pills narrow it to a genre, the toolbar's menu to a format.
struct WishlistSeriesPage: View {
    let series: [WishlistSeries]
    var genres: [BookGenre] = []
    var selectedGenre: BookGenre?
    var formats: [BookFormat] = []
    var selectedFormat: BookFormat?
    /// While the wishlist loads: the pull to refresh holds until it is in.
    var isLoading = false
    let onAction: (WishlistSeriesAction) -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass
    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }
    private var cardSize: CGSize { isLarge ? SeriesCardRail.largeCardSize : SeriesCardRail.cardSize }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !genres.isEmpty {
                    FilterPills(
                        pills: genres.map { FilterPills.Pill(id: $0.rawValue, label: $0.label) },
                        selected: selectedGenre?.rawValue
                    ) { onAction(.selectGenre($0.flatMap(BookGenre.init(rawValue:)))) }
                }
                CardGrid(minimumWidth: isLarge ? cardSize.width : 220) {
                    ForEach(series) { saga in
                        SeriesShowCard(series: saga.progress, isCompact: true, note: saga.countLine) {
                            onAction(.open(saga))
                        }
                        .largerText(isOn: isLarge)
                        .frame(height: cardSize.height)
                        .accessibilityIdentifier("wishlist-series-card")
                        .transition(.homeCard)
                    }
                }
                .padding(.horizontal, 20)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 4)
            .padding(.bottom, 32)
            .animation(.smooth, value: series)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Séries")
        .refreshable(until: isLoading) { onAction(.refresh) }
        .toolbar { formatMenu }
        .overlay {
            // A list not read yet says nothing of being empty: the spinner.
            if series.isEmpty, isLoading {
                ProgressView()
            } else if series.isEmpty {
                if selectedGenre == nil, selectedFormat == nil {
                    EmptyState(systemImage: "square.stack", title: "Aucune série", message: "Les séries de votre liste d'envies apparaîtront ici.")
                } else {
                    EmptyState(systemImage: "square.stack", title: "Aucune série", message: "Aucune série ne correspond à ces filtres.")
                }
            }
        }
    }

    @ToolbarContentBuilder private var formatMenu: some ToolbarContent {
        if formats.count > 1 || selectedFormat != nil {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Picker("Format", selection: Binding(
                        get: { selectedFormat },
                        set: { onAction(.selectFormat($0)) }
                    )) {
                        Text("Tout").tag(BookFormat?.none)
                        ForEach(formats, id: \.self) { format in
                            Text(format.shelfLabel).tag(BookFormat?.some(format))
                        }
                    }
                } label: {
                    ShelfFilterLabel(
                        symbol: "line.3.horizontal.decrease",
                        title: selectedFormat?.shelfLabel ?? String(localized: "Tout")
                    )
                }
            }
        }
    }
}

#Preview {
    NavigationStack {
        WishlistSeriesPage(series: Wishlist.preview.series, genres: Wishlist.preview.genres, formats: [.book, .audiobook]) { _ in }
    }
    .environment(\.colorScheme, .dark)
}

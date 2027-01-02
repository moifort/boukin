import SwiftUI

/// Counts always come from the full-library insights. The statistics page's
/// years can still be loading or only hold a few years of covers.
struct GenreInsightsPage: View {
    let insights: GenreInsights
    /// A genre to explore tapped: its page.
    let onExplore: (BookGenre) -> Void
    private let byGenre: [BookGenre: [Book]]
    private let byFormat: [BookFormat: [Book]]

    @State private var percentages = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass

    init(insights: GenreInsights, books: [Book] = [], onExplore: @escaping (BookGenre) -> Void) {
        self.insights = insights
        self.onExplore = onExplore
        byGenre = Dictionary(grouping: books, by: { $0.genre ?? .other })
        byFormat = Dictionary(grouping: books, by: \.format)
    }

    var body: some View {
        let figures = ReadingFigures(total: insights.readCount, percentages: percentages)
        ScrollView {
            VStack(alignment: .leading, spacing: 34) {
                if insights.shares.isEmpty {
                    EmptyState(
                        systemImage: "books.vertical",
                        title: insights.readCount == 0 ? "Aucun livre lu" : "Aucun genre renseigné"
                    )
                    .frame(minHeight: 160)
                } else {
                    GenreHighlights(shares: insights.shares, books: byGenre, figures: figures)
                }

                pair(showsTastes, !insights.formats.isEmpty) {
                    section("Goûts") {
                        if let average = insights.averageRating {
                            TasteMap(
                                tastes: insights.tastes, averageRating: average, gem: insights.gem,
                                reachesEdges: !(standsInColumns && !insights.formats.isEmpty)
                            )
                        }
                    }
                } trailing: {
                    section("Formats") {
                        FormatsCard(formats: insights.formats, books: byFormat, figures: figures)
                    }
                }
                pair(showsRecords, !insights.unexplored.isEmpty) {
                    section("Records") {
                        GenreRecordsCard(
                            longest: insights.longest,
                            fastest: insights.fastest,
                            mostDropped: insights.mostDropped
                        )
                    }
                } trailing: {
                    section("À explorer") {
                        UnexploredGenresCard(unexplored: insights.unexplored, onOpen: onExplore)
                    }
                }
            }
            .padding(.bottom, 32)
        }
        .background(.black)
        .foregroundStyle(.white)
        // Dark in both schemes: the statistics wall continues behind the genres.
        .environment(\.colorScheme, .dark)
        .accessibilityIdentifier("genre-insights")
        .toolbar {
            if insights.readCount > 0 {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(reduceMotion ? nil : .smooth(duration: 0.3)) { percentages.toggle() }
                    } label: {
                        if percentages {
                            Image(systemName: "percent")
                        } else {
                            HStack(spacing: 5) {
                                Image(systemName: "book").font(.subheadline)
                                Text(insights.readCount, format: .number)
                                    .font(.system(.body, design: .rounded, weight: .semibold))
                            }
                        }
                    }
                    .accessibilityLabel(percentages ? Text("Afficher le nombre de livres") : Text("Afficher les pourcentages"))
                    .accessibilityValue(insights.readCount == 1 ? Text("1 livre") : Text("\(insights.readCount) livres"))
                    .accessibilityIdentifier("genre-measure")
                }
            }
        }
        .transaction { if reduceMotion { $0.animation = nil } }
    }

    private var showsTastes: Bool { insights.tastes.count >= 3 && insights.averageRating != nil }
    private var showsRecords: Bool {
        insights.longest != nil || insights.fastest != nil || insights.mostDropped != nil
    }

    /// Two sections beside each other on an iPad; one alone takes the width.
    private var standsInColumns: Bool { TabSelection.standAtTop(in: sizeClass) }

    @ViewBuilder private func pair(
        _ showsLeading: Bool, _ showsTrailing: Bool,
        @ViewBuilder leading: () -> some View, @ViewBuilder trailing: () -> some View
    ) -> some View {
        if standsInColumns, showsLeading, showsTrailing {
            HStack(alignment: .top, spacing: -12) {
                leading().frame(maxWidth: .infinity, alignment: .leading)
                trailing().frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            if showsLeading { leading() }
            if showsTrailing { trailing() }
        }
    }

    private func section(_ title: LocalizedStringKey, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(title)
                .font(.title2.bold())
                .accessibilityAddTraits(.isHeader)
            content()
        }
        .padding(.horizontal, 20)
    }
}

/// A genre's share is relative to every book read, including unclassified ones.
struct ReadingFigures {
    let total: Int
    var percentages = false

    func display(_ count: Int) -> String {
        guard percentages, total > 0 else { return count.formatted() }
        return (Double(count) / Double(total)).formatted(.percent.precision(.fractionLength(0)))
    }
}

#Preview("Library") {
    NavigationStack {
        GenreInsightsPage(insights: .preview, books: ReadingYear.preview.flatMap(\.books)) { _ in }
    }
}

#Preview("First book") {
    NavigationStack {
        GenreInsightsPage(insights: .firstBook) { _ in }
    }
}

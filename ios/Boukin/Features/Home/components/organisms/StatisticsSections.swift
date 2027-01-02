import SwiftUI

/// The statistics under their hero: the year's figure and its bars, every
/// year as the covers of its books, the genres as posters. The reader's own
/// statistics page draws them under its cover wall, a friend's page under
/// their rows, its bars counting books alone. Dark: drawn on black.
struct StatisticsSections: View {
    let dashboard: Dashboard
    /// Nil while they are fetched: the years' place is left empty.
    let years: [ReadingYear]?
    let onOpenBook: (Book) -> Void
    /// Nil where the genres open nothing: a friend's are not the reader's screen.
    var onOpenGenres: (() -> Void)? = nil
    /// The bars count books alone, without the pages and hours to switch to:
    /// a friend's page.
    var booksOnly = false
    /// Which of them to draw: a friend's page sets the bars apart from the years.
    var parts: Parts = .all
    /// How many years show before « Voir plus » unfolds every other: a
    /// friend's page. Nil pages them by covers.
    var firstYears: Int? = nil
    /// The room above the bars: a friend's page sets them close under its hero.
    var chartTopPadding: CGFloat = 24
    /// How tall the bars stand: a friend's page draws them shorter.
    var chartBarHeight: CGFloat = 84
    /// The page's scroll, which follows a year enlarged or folded.
    var scroll: ScrollViewProxy? = nil
    /// The showcase's: the year enlarged on the first frame.
    var shownEnlargedYear: Int? = nil

    struct Parts: OptionSet {
        let rawValue: Int
        static let chart = Parts(rawValue: 1)
        static let years = Parts(rawValue: 2)
        static let genres = Parts(rawValue: 4)
        static let all: Parts = [.chart, .years, .genres]
    }

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var hasRead: Bool { dashboard.readCount > 0 }
    private var booksRead: [Book] { years?.flatMap(\.books) ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if parts.contains(.chart) {
            StatisticsChart(
                currentYear: dashboard.currentYear,
                booksPerYear: dashboard.booksPerYear,
                pagesPerMonth: dashboard.pagesPerMonth,
                hoursPerMonth: dashboard.hoursPerMonth,
                hasAudiobooks: !booksOnly && dashboard.hasAudiobooks,
                hasPrintedBooks: !booksOnly && dashboard.hasPrintedBooks,
                barHeight: chartBarHeight
            )
            .padding(.top, chartTopPadding)
            .background(alignment: .top) { tint }
            }

            // A failed fetch leaves the years out rather than a title alone.
            if parts.contains(.years), !hasRead || years?.isEmpty != true {
                yearsSection
                    .padding(.top, parts.contains(.chart) ? 44 : 0)
            }

            if parts.contains(.genres) {
                genresSection
                    .padding(.top, 40)
            }
        }
        .animation(reduceMotion ? nil : .smooth, value: years)
    }

    /// The colours of the last book read under the figures, faded in from the
    /// wall's black foot and out again: one cover blurred once, as a hero's.
    @ViewBuilder private var tint: some View {
        if let url = booksRead.lazy.compactMap(\.coverURL).first {
            CoverEffectImage(url: url, effect: .backdrop) { Color.clear }
                .frame(height: 380)
                .scaleEffect(1.5)
                .opacity(0.45)
                .mask {
                    // Eased in from the wall's black foot and out again: a
                    // straight ramp showed its two ends as lines.
                    LinearGradient(
                        stops: (0...12).map { step in
                            let t = Double(step) / 12
                            let rise = min(1, t / 0.4), fall = min(1, (1 - t) / 0.4)
                            let ease = { (x: Double) in x * x * (3 - 2 * x) }
                            return .init(color: .black.opacity(ease(rise) * ease(fall)), location: t)
                        },
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
                .padding(.top, -90)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    // MARK: - Sections

    private func header(_ title: LocalizedStringKey, opens action: (() -> Void)? = nil) -> some View {
        Group {
            if let action {
                Button(action: action) {
                    HStack(spacing: 6) {
                        Text(title)
                        Image(systemName: "chevron.right")
                            .font(.body.weight(.semibold))
                            .foregroundStyle(.white.opacity(0.7))
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            } else {
                Text(title)
            }
        }
        .font(.title2.weight(.bold))
        .foregroundStyle(.white)
        .accessibilityAddTraits(.isHeader)
        .padding(.horizontal, 20)
    }

    @ViewBuilder private var yearsSection: some View {
        VStack(alignment: .leading, spacing: 16) {
            header("Livres lus, année par année")
            Group {
                if !hasRead {
                    ReadingYearsPlaceholder(currentYear: dashboard.currentYear)
                } else if let years {
                    ReadingYearsGrid(years: years, currentYear: dashboard.currentYear, onOpen: { book in
                        onOpenBook(book)
                    }, firstYears: firstYears, scroll: scroll, shownEnlarged: shownEnlargedYear)
                    .transition(.opacity)
                } else {
                    ProgressView()
                        .frame(maxWidth: .infinity, minHeight: 120)
                }
            }
            .padding(.horizontal, 20)
        }
    }

    private var genresSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            header("Genres lus", opens: onOpenGenres)
            if dashboard.genres.isEmpty {
                GenrePostersPlaceholder()
            } else {
                GenrePosters(genres: dashboard.genres, books: booksRead, onOpen: onOpenGenres)
            }
        }
    }}

#Preview("Everything") {
    ScrollView {
        StatisticsSections(dashboard: .preview, years: ReadingYear.preview, onOpenBook: { _ in })
    }
    .background(.black)
    .environment(\.colorScheme, .dark)
}

#Preview("A friend's bars") {
    ScrollView {
        StatisticsSections(
            dashboard: .preview, years: ReadingYear.preview, onOpenBook: { _ in },
            booksOnly: true, parts: .chart
        )
    }
    .background(.black)
    .environment(\.colorScheme, .dark)
}

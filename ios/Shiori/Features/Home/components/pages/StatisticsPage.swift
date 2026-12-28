import SwiftUI

/// The library's figures in full, behind the line of figures under the home
/// screen's hero, drawn as the home and the book pages are now: the covers
/// read laid as a wall, the books read and the two shelves on its blur; the
/// year's figure, its record and its bars; every year as the covers of its
/// books; the genres as posters. Each figure opens the list it counts.
/// Stateless: the years come from the screen, nil while they load.
struct StatisticsPage: View {
    let dashboard: Dashboard
    /// The years read, a cover per book. Nil while they are fetched: the wall
    /// stands as its shapes, the years' place is left empty.
    let years: [ReadingYear]?
    let onAction: (HomeAction) -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var hasRead: Bool { dashboard.readCount > 0 }

    private var readThisYearLabel: String {
        let year = String(dashboard.currentYear)
        return dashboard.readThisYear > 1
            ? String(localized: "livres lus en \(year)")
            : String(localized: "livre lu en \(year)")
    }

    private var booksRead: [Book] { years?.flatMap(\.books) ?? [] }

    var body: some View {
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    StatisticsWall(covers: booksRead.compactMap(\.coverURL)) {
                        hero
                    }

                    StatisticsSections(
                        dashboard: dashboard,
                        years: years,
                        onOpenBook: { onAction(.openBook($0)) },
                        onOpenGenres: { onAction(.openGenres) },
                        scroll: scroll
                    )
                }
                .padding(.bottom, 32)
                .animation(reduceMotion ? nil : .smooth, value: years)
                .foldsEnlargedYearOnTap()
            }
        }
        // The wall runs up under the status bar and the back button's glass.
        .ignoresSafeArea(edges: .top)
        #if DEBUG
        .showcaseDemoScroll("statistics")
        #endif
        .background(.black)
        // Dark in both schemes: on black, under the cover wall.
        .environment(\.colorScheme, .dark)
        // The figures roll to their new values when a refresh lands.
        .contentTransition(.numericText())
        .navigationTitle("Statistiques")
        .navigationBarTitleDisplayMode(.inline)
        .immersiveNavigationBar()
        .toolbarBackground(.hidden, for: .navigationBar)
        .toolbar {
            // Said by the hero's own label; the title stays for VoiceOver and
            // the back button's menu.
            ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1) }
        }
    }

    // MARK: - Hero

    @ViewBuilder private var hero: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Statistiques")
                .font(.caption.weight(.semibold))
                .textCase(.uppercase)
                .tracking(0.5)
                .foregroundStyle(.white.opacity(0.8))
            if hasRead {
                Button {
                    onAction(.showLibrary(LibraryRequest(filter: .status(.read))))
                } label: {
                    // The year's books, as the chart's headline and its last bar
                    // count them: the list behind it holds every year's.
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        CountUp(value: dashboard.readThisYear)
                            .font(.system(size: 64, weight: .heavy, design: .rounded))
                            .foregroundStyle(.white.opacity(dashboard.readThisYear == 0 ? 0.35 : 1))
                        Text(readThisYearLabel)
                            .font(.title2.weight(.bold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                        Image(systemName: "chevron.right")
                            .font(.body.weight(.semibold))
                            .foregroundStyle(.white.opacity(0.7))
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("statistics-read")
            } else {
                Text("Aucun livre lu")
                    .font(.system(size: 34, weight: .heavy))
                    .padding(.top, 4)
                Text("Terminez un livre : sa couverture prendra place ici.")
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.85))
                    .padding(.top, 2)
            }
            HStack(spacing: 10) {
                Button {
                    onAction(.showLibrary(LibraryRequest(filter: .favorites)))
                } label: {
                    pill(
                        dashboard.favoriteCount > 0 ? "\(dashboard.favoriteCount) favoris" : "– favoris",
                        systemImage: "heart.fill",
                        opens: dashboard.favoriteCount > 0
                    )
                }
                .disabled(dashboard.favoriteCount == 0)
                Button {
                    onAction(.showLibrary(LibraryRequest(filter: .status(.toRead))))
                } label: {
                    pill(
                        "\(dashboard.toReadCount) sur la pile",
                        systemImage: "bookmark.fill",
                        opens: dashboard.toReadCount > 0
                    )
                }
                .disabled(dashboard.toReadCount == 0)
            }
            .buttonStyle(.action(.glass, height: 40))
            .padding(.top, hasRead ? 10 : 16)
        }
        .foregroundStyle(.white)
    }

    /// A shelf the hero opens: its count, and the chevron of a list behind it.
    private func pill(_ title: LocalizedStringKey, systemImage: String, opens: Bool) -> some View {
        HStack(spacing: 7) {
            Image(systemName: systemImage)
            Text(title)
                .lineLimit(1)
            if opens {
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .opacity(0.7)
            }
        }
        .font(.subheadline.weight(.semibold))
        .fixedSize()
    }
}

extension ReadingYear {
    static let preview: [ReadingYear] = {
        let titles = [
            "Silo", "One Piece", "Frieren", "Dune", "Dungeon Crawler Carl", "Hypérion", "Le Nom du vent",
            "Blue Lock", "Le Problème à trois corps", "L'Étranger", "Projet Dernière Chance", "Fils-des-Brumes",
        ]
        let genres: [BookGenre] = [.scienceFiction, .adventure, .fantasy, .scienceFiction, .adventure, .scienceFiction]
        func books(_ count: Int, year: Int) -> [Book] {
            (0..<count).map { index in
                var book = Book(
                    id: "\(year)-\(index)", title: titles[index % titles.count], authors: [], status: .read,
                    finishedAt: .now
                )
                book.genre = genres[index % genres.count]
                // A heart, stars or nothing: the feet of a year enlarged.
                book.favorite = index % 5 == 0
                book.rating = index % 4 == 3 ? nil : Double(index % 3) + 2.5
                return book
            }
        }
        return [
            .init(year: 2026, count: 18, books: books(18, year: 2026)),
            .init(year: 2025, count: 16, books: books(16, year: 2025)),
            .init(year: 2024, count: 21, books: books(21, year: 2024)),
            .init(year: 2023, count: 14, books: books(14, year: 2023)),
            // Past the eighty covers: behind « Voir plus ».
            .init(year: 2022, count: 12, books: books(12, year: 2022)),
        ]
    }()
}

#Preview {
    NavigationStack {
        StatisticsPage(dashboard: .preview, years: ReadingYear.preview) { _ in }
    }
}

#Preview("Loading") {
    NavigationStack {
        StatisticsPage(dashboard: .preview, years: nil) { _ in }
    }
}

#Preview("First book") {
    NavigationStack {
        StatisticsPage(dashboard: .firstBook, years: []) { _ in }
    }
}

/// A figure that counts up to its value when it appears, slowing as it
/// arrives, and rolls to a new value afterwards. Under "Reduce Motion" it
/// stands at its value at once.
private struct CountUp: View {
    #if DEBUG
    @Environment(\.showcaseDemoOn) private var showcaseDemoOn
    #endif
    let value: Int

    @State private var shown = 0
    @State private var counted = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Text(counted ? value : shown, format: .number)
            .monospacedDigit()
            .contentTransition(.numericText(value: Double(counted ? value : shown)))
            .animation(reduceMotion ? nil : .snappy(duration: 0.25), value: value)
            .task {
                #if DEBUG
                // The App Store preview counts on its own cue (`hero-count`).
                if showcaseDemoOn { return }
                #endif
                await count()
            }
            #if DEBUG
            .onShowcaseDemo("hero-count") { _ in Task { await count() } }
            #endif
            .accessibilityLabel(Text(value, format: .number))
    }

    private func count() async {
        guard !counted else { return }
        guard !reduceMotion, value > 0 else {
            counted = true
            return
        }
        let beats = min(value, 28)
        for beat in 1...beats {
            // Ease-out: quick at first, each beat a little longer.
            let progress = Double(beat) / Double(beats)
            withAnimation(.snappy(duration: 0.12)) {
                shown = Int((Double(value) * (1 - pow(1 - progress, 2))).rounded())
            }
            try? await Task.sleep(for: .milliseconds(18 + Int(34 * progress)))
            // The page left: the last value at once, rather than every beat without its pause.
            if Task.isCancelled { break }
        }
        counted = true
    }
}

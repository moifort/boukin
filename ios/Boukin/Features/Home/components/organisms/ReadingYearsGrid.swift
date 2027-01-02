import SwiftUI

/// Every year read as the covers of its books, nine to a row, the latest year
/// first: the figure beside it, the covers drawing how big it was. The years
/// past stand a little dimmer than the running one.
///
/// Each year shows all its books; the years are added, the latest first, while
/// the covers already shown stay under eighty: the year that starts below the
/// line is shown whole, past it if need be. « Voir plus » adds the next years
/// by the same measure. A friend's page shows its last few years instead, and
/// « Voir plus » unfolds every other.
///
/// A tap anywhere on a year enlarges its covers in place, as many to a row as
/// in « Livres » (`CoverGridSize`), across the width with their heart or stars:
/// too small to aim at before, they open their book only then. Its figure folds them back, and so does a tap outside
/// the year (`foldsEnlargedYearOnTap`). One year at a time.
///
/// On an iPad every year stands a little larger, its hearts and stars at the
/// covers' feet, and a cover opens its book at once: nothing to enlarge.
///
/// Plain thumbnails, decoded at the size they are drawn: a few dozen of them
/// cost no more to scroll than a library row.
struct ReadingYearsGrid: View {
    let years: [ReadingYear]
    let currentYear: Int
    let onOpen: (Book) -> Void
    /// How many years show before « Voir plus » unfolds every other: a
    /// friend's page. Nil pages them by covers.
    var firstYears: Int? = nil
    /// The page's scroll, brought back to a year whose header would leave the
    /// screen as it is enlarged or folded.
    var scroll: ScrollViewProxy?
    /// The showcase's: the year enlarged on the first frame.
    var shownEnlarged: Int?

    static let columns = 9
    /// About the covers a page of years holds before « Voir plus ».
    static let coversPerPage = 80
    /// The covers downloaded ahead of the scroll: a year can hold hundreds, and
    /// the rest load as they are reached.
    static let coversPrefetched = 140
    private static let spacing: CGFloat = 4
    /// What the status bar and the page's floating buttons cover at the top.
    private static let barsHeight: CGFloat = 110

    @State private var width: CGFloat = 0
    @State private var pages = 1
    /// The year whose covers are enlarged, one at a time.
    @State private var enlarged: Int?
    @State private var headersOnScreen: Set<Int> = []
    /// When a year last changed size.
    @State private var lastChange = Date.distantPast
    /// Where the years stand on the page, whatever its scroll.
    @State private var frame: CGRect = .null
    @Environment(\.enlargedYearPageTap) private var pageTap
    @Environment(\.coverGridSize) private var gridSize
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// How many of `years` the first `pages` pages hold: a year joins a page
    /// while the covers before it stay under `coversPerPage`, whole even when
    /// it runs past them.
    static func shownCount(of years: [ReadingYear], pages: Int) -> Int {
        var page = 1, covers = 0
        for (index, year) in years.enumerated() {
            if covers >= coversPerPage {
                page += 1
                covers = 0
                if page > pages { return index }
            }
            covers += year.books.count
        }
        return years.count
    }

    /// An iPad's years: large enough to aim at and to carry their marks.
    private var standsOpen: Bool { TabSelection.standAtTop(in: sizeClass) }
    /// The narrowest a cover gets there.
    private static let openMinimum: CGFloat = 84

    private func tileWidth(columns: Int, in width: CGFloat) -> CGFloat {
        max(0, (width - Self.spacing * CGFloat(columns - 1)) / CGFloat(columns))
    }

    var body: some View {
        let shown = firstYears.map { pages > 1 ? years.count : min($0, years.count) }
            ?? Self.shownCount(of: years, pages: pages)
        VStack(alignment: .leading, spacing: 22) {
            ForEach(years.prefix(shown)) { year in
                row(year)
                    .transition(reduceMotion ? .opacity : .opacity.combined(with: .offset(y: 12)))
            }
            if shown < years.count {
                Button {
                    withAnimation(reduceMotion ? .smooth : .spring(duration: 0.45, bounce: 0.1)) { pages += 1 }
                } label: {
                    HStack(spacing: 6) {
                        Text("Voir plus")
                        Image(systemName: "chevron.down")
                            .font(.caption.weight(.bold))
                            .opacity(0.7)
                    }
                    .font(.subheadline.weight(.semibold))
                    .fixedSize()
                }
                .buttonStyle(.action(.glass, height: 32))
                .padding(.leading, 72)
                .padding(.top, -8)
                .transition(.opacity)
                .accessibilityIdentifier("statistics-years-more")
            }
        }
        // The room the page gives, never what the tiles take: their width is
        // fixed from this one, and measured on themselves they would hold the
        // page as wide as it was before a rotation.
        .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .onAppear { if let shownEnlarged { enlarged = shownEnlarged } }
        // Between two years, or beside « Voir plus ».
        .background { Color.clear.contentShape(.rect).onTapGesture { foldEnlarged() } }
        .onGeometryChange(for: CGRect.self) { $0.frame(in: .named(EnlargedYearPageTap.space)) } action: { frame = $0 }
        .onChange(of: pageTap) {
            // The years answer the taps on themselves.
            guard let pageTap, !frame.contains(pageTap.location) else { return }
            // Tapped above the years, nothing on the screen moves: the page stays.
            foldEnlarged(follows: pageTap.location.y > frame.maxY)
        }
    }

    // MARK: - Enlarging a year

    /// Enlarges `year` or folds it back; the one enlarged before folds. The page
    /// follows when the year's header would leave the screen: the covers above
    /// it folding, or its own from far down.
    private func toggle(_ year: Int, follows: Bool = true) {
        lastChange = .now
        let reveals = follows && Self.needsReveal(toggling: year, enlarged: enlarged, headerOnScreen: headersOnScreen.contains(year))
        withAnimation(reduceMotion ? nil : .spring(duration: 0.5, bounce: 0.08)) {
            enlarged = enlarged == year ? nil : year
            if reveals { scroll?.scrollTo(Self.headerID(year), anchor: UnitPoint(x: 0.5, y: 0.18)) }
        }
    }

    /// Whether the page must scroll back to a year's header as it is toggled:
    /// a later year, drawn above, folds and pulls everything up, or the header
    /// is already off the screen.
    static func needsReveal(toggling year: Int, enlarged: Int?, headerOnScreen: Bool) -> Bool {
        if !headerOnScreen { return true }
        guard let enlarged else { return false }
        return enlarged > year
    }

    private func foldEnlarged(follows: Bool = true) {
        if let enlarged, isTap { toggle(enlarged, follows: follows) }
    }

    /// A double tap lands its second on the year just enlarged, which would open
    /// a book nobody aimed at, or fold the year back.
    private var isTap: Bool { Date.now.timeIntervalSince(lastChange) > 0.35 }

    static func headerID(_ year: Int) -> String { "reading-year-\(year)" }

    // MARK: - A year

    private func row(_ year: ReadingYear) -> some View {
        let isCurrent = year.year == currentYear
        let isEnlarged = !standsOpen && enlarged == year.year
        // The figure beside the covers, or over them once they take the width.
        let layout = isEnlarged
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return layout {
            header(year, isCurrent: isCurrent, isEnlarged: isEnlarged)
            covers(year, isEnlarged: isEnlarged)
                .opacity(isCurrent || isEnlarged || standsOpen ? 1 : 0.8)
                // Folded, a tap on a cover is a tap on its year.
                .allowsHitTesting(isEnlarged || standsOpen)
                .accessibilityHidden(!isEnlarged && !standsOpen)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
        // The figure is the year's button; this widens it to the covers.
        .onTapGesture { if !standsOpen, !isEnlarged, isTap { toggle(year.year) } }
        .padding(.bottom, isEnlarged ? 10 : 0)
    }

    /// The year's figure, which enlarges its covers in place and folds them.
    private func header(_ year: ReadingYear, isCurrent: Bool, isEnlarged: Bool) -> some View {
        let layout = isEnlarged
            ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
            : AnyLayout(VStackLayout(alignment: .leading, spacing: 0))
        return Button { if isTap { toggle(year.year) } } label: {
            layout {
                Text(year.count, format: .number)
                    .font(.system(isCurrent || isEnlarged ? .title : .title2, design: .rounded, weight: .heavy))
                    .monospacedDigit()
                HStack(spacing: 4) {
                    Text(String(year.year))
                        .font((isEnlarged ? Font.subheadline : .caption).weight(.semibold))
                        .tracking(0.5)
                    if !standsOpen {
                        Image(systemName: "chevron.down")
                            .font(.caption2.weight(.bold))
                            .rotationEffect(.degrees(isEnlarged ? 180 : 0))
                            .accessibilityHidden(true)
                    }
                }
                .foregroundStyle(.white.opacity(0.7))
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .frame(width: isEnlarged ? max(0, width) : 60, alignment: .leading)
            // Beside the covers the figure has 60 points, whatever the text size.
            .dynamicTypeSize(...(isEnlarged ? DynamicTypeSize.accessibility5 : .xxLarge))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .allowsHitTesting(!standsOpen)
        .id(Self.headerID(year.year))
        .onGeometryChange(for: Bool.self) { proxy in
            // The page runs up under the status bar and the floating buttons.
            guard let page = proxy.bounds(of: .scrollView) else { return true }
            return page.minY <= -Self.barsHeight && page.maxY >= proxy.size.height
        } action: { isVisible in
            if isVisible { headersOnScreen.insert(year.year) } else { headersOnScreen.remove(year.year) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityRemoveTraits(standsOpen ? .isButton : [])
        .accessibilityHint(
            standsOpen ? Text(verbatim: "")
                : isEnlarged ? Text("Réduit les couvertures de l’année") : Text("Agrandit les couvertures de l’année")
        )
        .accessibilityIdentifier("statistics-year-\(year.year)")
    }

    private func covers(_ year: ReadingYear, isEnlarged: Bool) -> some View {
        let showsMarks = isEnlarged || standsOpen
        let beside = max(0, width - 72)
        let columns = standsOpen
            ? max(Self.columns - 2, Int((beside + Self.spacing) / (Self.openMinimum + Self.spacing)))
            : isEnlarged
            ? gridSize.columns(in: width, spacing: Self.spacing, isWide: sizeClass == .regular)
            : Self.columns
        let tile = tileWidth(columns: columns, in: isEnlarged ? width : beside)
        // Not before the width is known: tiles of no size would all fit on the
        // screen, and a big year would load every cover at once.
        return Group {
            if tile > 0 {
                LazyVGrid(
                    columns: Array(repeating: GridItem(.fixed(tile), spacing: Self.spacing), count: columns),
                    alignment: .leading,
                    spacing: Self.spacing
                ) {
                    ForEach(year.books) { book in
                        Button { if isTap { onOpen(book) } } label: {
                            BookCover(
                                book: book, width: tile, showsAudioTag: false, cornerRadius: showsMarks ? 4 : 2
                            )
                            .overlay(alignment: .bottom) {
                                if showsMarks {
                                    MosaicRating(book: book)
                                        .transition(.opacity)
                                }
                            }
                            .clipShape(.rect(cornerRadius: showsMarks ? 4 : 2))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(book.title)
                        .accessibilityValue((showsMarks ? LibraryMosaicFoot(book)?.spoken : nil) ?? Text(verbatim: ""))
                    }
                }
            }
        }
        // Their marks at the size of an iPad's smallest covers, whatever the
        // reader's grids are set to.
        .transformEnvironment(\.coverGridSize) { if standsOpen { $0 = .small } }
        // Small thumbnails while folded; enlarged, the size they are drawn at.
        .environment(\.coverMaxPixelSize, isEnlarged ? nil : sizeClass == .regular ? 300 : 120)
    }
}

/// A tap on a page showing `ReadingYearsGrid`, which folds the year enlarged
/// when it falls outside the years.
struct EnlargedYearPageTap: Equatable {
    static let space = "enlarged-year-page"

    let location: CGPoint
    /// Two taps on the same point are two taps.
    let id = UUID()
}

extension EnvironmentValues {
    @Entry var enlargedYearPageTap: EnlargedYearPageTap?
}

extension View {
    /// Set on the content of the page's scroll: a tap anywhere on it reaches
    /// the years below, beside the buttons' own, never in their place.
    func foldsEnlargedYearOnTap() -> some View { modifier(FoldsEnlargedYearOnTap()) }
}

private struct FoldsEnlargedYearOnTap: ViewModifier {
    @State private var tap: EnlargedYearPageTap?

    func body(content: Content) -> some View {
        content
            .environment(\.enlargedYearPageTap, tap)
            .contentShape(.rect)
            .simultaneousGesture(
                SpatialTapGesture(coordinateSpace: .named(EnlargedYearPageTap.space))
                    .onEnded { tap = EnlargedYearPageTap(location: $0.location) }
            )
            .coordinateSpace(.named(EnlargedYearPageTap.space))
    }
}

/// The section's place for a reader who has finished nothing yet: the year's
/// row of empty covers, and what will fill it.
struct ReadingYearsPlaceholder: View {
    let currentYear: Int

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(0, format: .number)
                    .font(.system(.title, design: .rounded, weight: .heavy))
                    .foregroundStyle(.white.opacity(0.35))
                Text(String(currentYear))
                    .font(.caption.weight(.semibold))
                    .tracking(0.5)
                    .foregroundStyle(.white.opacity(0.7))
            }
            .frame(width: 60, alignment: .leading)

            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 4) {
                    ForEach(0..<ReadingYearsGrid.columns, id: \.self) { _ in
                        RoundedRectangle(cornerRadius: 2)
                            .fill(.white.opacity(0.08))
                            .aspectRatio(2 / 3, contentMode: .fit)
                    }
                }
                Text("Chaque livre terminé y pose sa couverture.")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.6))
            }
        }
        .accessibilityElement(children: .combine)
    }
}

#Preview {
    ScrollView {
        ReadingYearsGrid(years: ReadingYear.preview, currentYear: 2026) { _ in }
            .padding(.horizontal, 20)
        ReadingYearsPlaceholder(currentYear: 2026)
            .padding(20)
    }
    .background(.black)
    .environment(\.colorScheme, .dark)
}

#Preview("A year enlarged") {
    ScrollView {
        ReadingYearsGrid(years: ReadingYear.preview, currentYear: 2026, onOpen: { _ in }, shownEnlarged: 2025)
            .padding(.horizontal, 20)
    }
    .background(.black)
    .environment(\.colorScheme, .dark)
}

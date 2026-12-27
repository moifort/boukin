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
/// A tap anywhere on a year enlarges its covers in place, five to a row across
/// the width with their heart or stars: too small to aim at before, they open
/// their book only then. Its figure folds them back, and so does a tap outside
/// the year (`foldsEnlargedYearOnTap`); two fingers spread or pinched do both.
/// One year at a time.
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
    /// The covers to a row of the year enlarged, as in « Livres ».
    static let enlargedColumns = 5
    /// About the covers a page of years holds before « Voir plus ».
    static let coversPerPage = 80
    private static let spacing: CGFloat = 4
    /// What the status bar and the page's floating buttons cover at the top.
    private static let barsHeight: CGFloat = 110

    @State private var width: CGFloat = 0
    @State private var pages = 1
    /// The year whose covers are enlarged, one at a time.
    @State private var enlarged: Int?
    @State private var headersOnScreen: Set<Int> = []
    /// Whether the pinch under way has already enlarged or folded its year.
    @State private var pinchAnswered = false
    @GestureState private var isPinching = false
    /// When a year last changed size, or a pinch ended.
    @State private var lastChange = Date.distantPast
    /// Where the years stand on the page, whatever its scroll.
    @State private var frame: CGRect = .null
    @Environment(\.enlargedYearPageTap) private var pageTap
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// How many of `years` the first `pages` pages hold: a year joins a page
    /// while the covers before it stay under `coversPerPage`, whole even when
    /// it runs past them. A year holds 63 covers at most, so the first page
    /// always shows two years when there are two.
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
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .onAppear { if let shownEnlarged { enlarged = shownEnlarged } }
        .onChange(of: isPinching) {
            if !isPinching {
                pinchAnswered = false
                lastChange = .now
            }
        }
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

    /// A finger left on a cover or a figure as a pinch ends lifts as a tap, and
    /// a double tap lands its second on the year just enlarged: either would
    /// open a book nobody aimed at, or fold the year back.
    private var isTap: Bool { !isPinching && Date.now.timeIntervalSince(lastChange) > 0.35 }

    static func headerID(_ year: Int) -> String { "reading-year-\(year)" }

    /// Two fingers spread on a year enlarge it, pinched they fold it, once a
    /// gesture. Beside the scroll and the covers' taps, never in their place.
    private func pinch(_ year: Int) -> some Gesture {
        MagnifyGesture(minimumScaleDelta: 0.05)
            .updating($isPinching) { _, pinching, _ in pinching = true }
            .onChanged { value in
                guard !pinchAnswered else { return }
                let isEnlarged = enlarged == year
                guard isEnlarged ? value.magnification < 0.85 : value.magnification > 1.15 else { return }
                pinchAnswered = true
                toggle(year)
            }
            .onEnded { _ in pinchAnswered = false }
    }

    // MARK: - A year

    private func row(_ year: ReadingYear) -> some View {
        let isCurrent = year.year == currentYear
        let isEnlarged = enlarged == year.year
        // The figure beside the covers, or over them once they take the width.
        let layout = isEnlarged
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return layout {
            header(year, isCurrent: isCurrent, isEnlarged: isEnlarged)
            covers(year, isEnlarged: isEnlarged)
                .opacity(isCurrent || isEnlarged ? 1 : 0.8)
                // Folded, a tap on a cover is a tap on its year.
                .allowsHitTesting(isEnlarged)
                .accessibilityHidden(!isEnlarged)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
        // The figure is the year's button; this widens it to the covers.
        .onTapGesture { if !isEnlarged, isTap { toggle(year.year) } }
        .simultaneousGesture(pinch(year.year))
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
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.bold))
                        .rotationEffect(.degrees(isEnlarged ? 180 : 0))
                        .accessibilityHidden(true)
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
        .id(Self.headerID(year.year))
        .onGeometryChange(for: Bool.self) { proxy in
            // The page runs up under the status bar and the floating buttons.
            guard let page = proxy.bounds(of: .scrollView) else { return true }
            return page.minY <= -Self.barsHeight && page.maxY >= proxy.size.height
        } action: { isVisible in
            if isVisible { headersOnScreen.insert(year.year) } else { headersOnScreen.remove(year.year) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityHint(isEnlarged ? Text("Réduit les couvertures de l’année") : Text("Agrandit les couvertures de l’année"))
        .accessibilityIdentifier("statistics-year-\(year.year)")
    }

    private func covers(_ year: ReadingYear, isEnlarged: Bool) -> some View {
        let columns = isEnlarged ? Self.enlargedColumns : Self.columns
        let tile = tileWidth(columns: columns, in: isEnlarged ? width : width - 72)
        return VStack(alignment: .leading, spacing: 6) {
            LazyVGrid(
                columns: Array(repeating: GridItem(.fixed(tile), spacing: Self.spacing), count: columns),
                alignment: .leading,
                spacing: Self.spacing
            ) {
                ForEach(year.books) { book in
                    Button { if isTap { onOpen(book) } } label: {
                        BookCover(
                            book: book, width: tile, showsFormatBadge: false, cornerRadius: isEnlarged ? 4 : 2
                        )
                        .overlay(alignment: .bottom) {
                            if isEnlarged {
                                MosaicRating(book: book)
                                    .transition(.opacity)
                            }
                        }
                        .clipShape(.rect(cornerRadius: isEnlarged ? 4 : 2))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(book.title)
                    .accessibilityValue((isEnlarged ? LibraryMosaicFoot(book)?.spoken : nil) ?? Text(verbatim: ""))
                }
            }
            let more = year.count - year.books.count
            if more > 0 {
                (more == 1 ? Text("et 1 autre") : Text("et \(more) autres"))
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.6))
            }
        }
        // Small thumbnails while folded; enlarged, the size they are drawn at.
        .environment(\.coverMaxPixelSize, isEnlarged ? nil : 120)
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

import SwiftUI

/// The year's figure and its record above a row of thin white bars, then the
/// measure to show, as capsules: books per year, pages or hours per month.
///
/// Monochrome, as the player and the book pages are: the record's bar in full
/// white, the others half, every bar on a faint track of the same height so
/// an empty month still has its place. The figure that matters is written
/// above; the bars give the shape of the year, so they carry no axis. The
/// books per year are the exception: the hero already says the year's books,
/// so each bar carries its own count and nothing stands above them.
///
/// An iPad has room for every measure at once: a card for each, side by side,
/// and no choice to make.
struct StatisticsChart: View {
    #if DEBUG
    @Environment(\.showcaseDemoOn) private var showcaseDemoOn
    #endif
    enum Metric: String, CaseIterable, Identifiable {
        case books, pages, hours
        var id: String { rawValue }

        var label: LocalizedStringKey {
            switch self {
            case .books: "Livres"
            case .pages: "Pages"
            case .hours: "Heures"
            }
        }

        var name: String {
            switch self {
            case .books: String(localized: "Livres")
            case .pages: String(localized: "Pages")
            case .hours: String(localized: "Heures")
            }
        }
    }

    let currentYear: Int
    let booksPerYear: [Dashboard.YearCount]
    let pagesPerMonth: [Dashboard.MonthPages]
    let hoursPerMonth: [Dashboard.MonthHours]
    /// Without a recording on the shelf the hours are twelve empty bars, so
    /// their capsule is left out rather than drawn at zero.
    var hasAudiobooks = true
    /// A library of recordings only has no pages to chart, likewise.
    var hasPrintedBooks = true
    /// How tall the bars stand: a friend's page draws them shorter.
    var barHeight: CGFloat = 84

    /// Books first, the one measure every library has; the choice survives a
    /// relaunch, so a reader who listens finds the hours every time.
    @AppStorage("home.chart.metric") private var storedMetric: String = Metric.books.rawValue
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// Whether the bars have risen: they grow from nothing, one after the
    /// other, the first time the chart comes into view.
    @State private var risen = false
    #if DEBUG
    /// The measure the App Store preview shows, which leaves the reader's own choice alone.
    @State private var demoMetric: Metric?
    #endif

    private var metrics: [Metric] {
        Metric.allCases.filter { metric in
            switch metric {
            case .books: true
            case .pages: hasPrintedBooks
            case .hours: hasAudiobooks
            }
        }
    }

    private var metric: Metric {
        #if DEBUG
        if let demoMetric, metrics.contains(demoMetric) { return demoMetric }
        #endif
        let stored = Metric(rawValue: storedMetric) ?? .books
        return metrics.contains(stored) ? stored : .books
    }

    /// The bars of the measure shown: a label under each, the value it stands for.
    private func bars(of metric: Metric) -> [(label: String, value: Int)] {
        switch metric {
        case .books:
            booksPerYear.map { (String(String($0.year).suffix(2)), $0.count) }
        case .pages:
            pagesPerMonth.map { (Self.monthLetter($0.month), $0.pages) }
        case .hours:
            hoursPerMonth.map { (Self.monthLetter($0.month), $0.hours) }
        }
    }

    private var standsSideBySide: Bool { metrics.count > 1 && TabSelection.standAtTop(in: sizeClass) }

    var body: some View {
        Group {
            if standsSideBySide { cards } else { choice }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("statistics-chart")
    }

    private var cards: some View {
        HStack(alignment: .top, spacing: 14) {
            ForEach(metrics) { metric in
                VStack(spacing: 0) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        figure(label: metric.name, value: total(of: metric))
                        Spacer(minLength: 0)
                        if let record = record(of: metric, shortName: true) {
                            figure(label: record.label, value: record.value, alignment: .trailing)
                        }
                    }
                    .padding(.horizontal, 2)
                    .padding(.bottom, 16)
                    barRow(of: metric, counted: false)
                }
                .padding(14)
                .background(.white.opacity(0.08), in: .rect(cornerRadius: 20))
            }
        }
        .padding(.horizontal, 20)
    }

    private var choice: some View {
        VStack(spacing: 0) {
            if metric != .books {
                figures
                    .padding(.bottom, 18)
                    .transition(.opacity)
            }
            barRow(of: metric, counted: metric == .books)
            // One measure alone needs no choice.
            if metrics.count > 1 {
                picker
                    .padding(.top, 26)
            }
        }
        .padding(.horizontal, 28)
        .animation(reduceMotion ? nil : .smooth, value: metric)
    }

    // MARK: - Figures

    private var figures: some View {
        HStack(alignment: .firstTextBaseline) {
            figure(label: totalLabel, value: total(of: metric))
            Spacer(minLength: 12)
            if let record = record(of: metric) {
                figure(label: record.label, value: record.value, alignment: .trailing)
                    .transition(.opacity)
            }
        }
        .animation(reduceMotion ? nil : .smooth, value: metric)
    }

    private func figure(label: String, value: Int, alignment: HorizontalAlignment = .leading) -> some View {
        VStack(alignment: alignment, spacing: 2) {
            Text(label)
                .font((standsSideBySide ? Font.caption2 : .caption).weight(.semibold))
                .textCase(.uppercase)
                .tracking(0.5)
                .foregroundStyle(.white.opacity(0.7))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            Text(value, format: .number)
                .font(.system(standsSideBySide ? .title2 : .title, design: .rounded, weight: .heavy))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .contentTransition(.numericText(value: Double(value)))
        }
        .accessibilityElement(children: .combine)
    }

    private var totalLabel: String {
        switch metric {
        case .books: String(localized: "Livres lus en \(String(currentYear))")
        case .pages: String(localized: "Pages lues en \(String(currentYear))")
        case .hours: String(localized: "Heures écoutées en \(String(currentYear))")
        }
    }

    private func total(of metric: Metric) -> Int {
        switch metric {
        case .books: booksPerYear.first { $0.year == currentYear }?.count ?? 0
        case .pages: pagesPerMonth.reduce(0) { $0 + $1.pages }
        case .hours: hoursPerMonth.reduce(0) { $0 + $1.hours }
        }
    }

    /// The best period of the chart, named: a month of this year, or a year.
    /// None until something was read.
    private func record(of metric: Metric, shortName: Bool = false) -> (label: String, value: Int, index: Int)? {
        let bars = bars(of: metric)
        guard let best = bars.indices.max(by: { bars[$0].value < bars[$1].value }), bars[best].value > 0
        else { return nil }
        let name: String = switch metric {
        case .books: String(booksPerYear[best].year)
        case .pages: Self.monthName(pagesPerMonth[best].month, short: shortName)
        case .hours: Self.monthName(hoursPerMonth[best].month, short: shortName)
        }
        return (String(localized: "\(name), record"), bars[best].value, best)
    }

    // MARK: - Bars

    private func barRow(of metric: Metric, counted: Bool) -> some View {
        let bars = bars(of: metric)
        let peak = max(bars.map(\.value).max() ?? 0, 1)
        let recordIndex = record(of: metric)?.index
        return HStack(alignment: .bottom, spacing: 0) {
            ForEach(Array(bars.enumerated()), id: \.offset) { index, bar in
                VStack(spacing: 8) {
                    if counted {
                        Text(bar.value, format: .number)
                            .font(index == recordIndex ? .subheadline.weight(.heavy) : .footnote.weight(.bold))
                            .monospacedDigit()
                            .foregroundStyle(.white.opacity(index == recordIndex ? 1 : (bar.value > 0 ? 0.75 : 0.3)))
                            .lineLimit(1)
                            .fixedSize()
                            .contentTransition(.numericText(value: Double(bar.value)))
                            .transition(.opacity)
                    }
                    ZStack(alignment: .bottom) {
                        Capsule().fill(.white.opacity(0.14))
                        if bar.value > 0 {
                            Capsule()
                                .fill(.white.opacity(index == recordIndex ? 1 : 0.55))
                                .frame(height: risen ? max(8, barHeight * CGFloat(bar.value) / CGFloat(peak)) : 0)
                                .opacity(risen ? 1 : 0)
                                // Each bar a beat after the one before it.
                                .animation(
                                    reduceMotion ? nil : .spring(duration: 0.9, bounce: 0.18).delay(Double(index) * 0.05),
                                    value: risen
                                )
                        }
                    }
                    .frame(width: 8, height: barHeight)
                    Text(bar.label)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.white.opacity(index == recordIndex ? 0.95 : 0.5))
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(counted ? Text("\(String(booksPerYear[index].year)) : \(bar.value) livres") : Text(verbatim: ""))
            }
        }
        // Read out as the figures above say it, except the books per year,
        // whose counts only the bars carry.
        .accessibilityHidden(!counted)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        // Risen once, as soon as a quarter of the row is on screen: with the
        // page's opening when the chart shows there, as the figure above
        // counts up; a chart further down waits for the reader to reach it.
        .onScrollVisibilityChange(threshold: 0.25) { visible in
            #if DEBUG
            // The App Store preview raises them on its own cue (`bars-rise`).
            if showcaseDemoOn { return }
            #endif
            if visible { risen = true }
        }
        #if DEBUG
        .onShowcaseDemo("bars-rise") { _ in risen = true }
        .onShowcaseDemo("metric") { step in
            demoMetric = step.target.flatMap(Metric.init(rawValue:))
        }
        #endif
    }

    // MARK: - Picker

    private var picker: some View {
        HStack(spacing: 10) {
            ForEach(metrics) { item in
                Button {
                    storedMetric = item.rawValue
                } label: {
                    Text(item.label)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                        .fixedSize()
                }
                .buttonStyle(.action(item == metric ? .white : .glass, height: 40))
                .accessibilityAddTraits(item == metric ? .isSelected : [])
            }
        }
        .animation(reduceMotion ? nil : .snappy, value: metric)
        .accessibilityIdentifier("home-chart-metric")
    }

    // MARK: - Months

    private static func monthLetter(_ month: Int) -> String {
        Calendar.current.veryShortStandaloneMonthSymbols[month - 1]
    }

    private static func monthName(_ month: Int, short: Bool = false) -> String {
        let names = short ? Calendar.current.shortStandaloneMonthSymbols : Calendar.current.standaloneMonthSymbols
        return names[month - 1].localizedCapitalized
    }
}

#Preview {
    StatisticsChart(
        currentYear: 2026,
        booksPerYear: Dashboard.preview.booksPerYear,
        pagesPerMonth: Dashboard.preview.pagesPerMonth,
        hoursPerMonth: Dashboard.preview.hoursPerMonth
    )
    .padding(.vertical)
    .background(.black)
    .environment(\.colorScheme, .dark)
}

#Preview("First book") {
    StatisticsChart(
        currentYear: 2026,
        booksPerYear: Dashboard.firstBook.booksPerYear,
        pagesPerMonth: Dashboard.firstBook.pagesPerMonth,
        hoursPerMonth: Dashboard.firstBook.hoursPerMonth,
        hasAudiobooks: false
    )
    .padding(.vertical)
    .background(.black)
    .environment(\.colorScheme, .dark)
}

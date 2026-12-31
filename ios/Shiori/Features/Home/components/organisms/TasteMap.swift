import SwiftUI

/// The horizontal dimension is the size of a shelf, the vertical one its
/// rating. The first selection is the server's discovery when there is one.
struct TasteMap: View {
    let tastes: [GenreInsights.Taste]
    let averageRating: Double
    let gem: GenreInsights.Taste?
    /// Off where another section stands beside it: its plot then keeps to its
    /// own margins.
    var reachesEdges = true

    @State private var selectedID: GenreInsights.Taste.ID?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var selected: GenreInsights.Taste? {
        tastes.first { $0.id == selectedID } ?? gem ?? tastes.first
    }

    var body: some View {
        if let selected {
            VStack(spacing: 0) {
                // A menu keeps every place reachable, including two shelves
                // with exactly the same number of books and average rating.
                Menu {
                    ForEach(tastes) { taste in
                        Button { select(taste) } label: {
                            Text(taste.label)
                            Text(summary(taste))
                        }
                    }
                } label: {
                    detail(selected)
                }
                .menuStyle(.button)
                .buttonStyle(.plain)
                .menuIndicator(.hidden)
                .accessibilityLabel(selected.label)
                .accessibilityValue(summary(selected))
                .accessibilityIdentifier("genre-taste")
                GeometryReader { proxy in
                    let plot = Plot(tastes: tastes, average: averageRating, width: proxy.size.width)
                    chart(plot, selected: selected)
                }
                .frame(height: 260)
                .padding(.horizontal, reachesEdges ? -20 : 0)
            }
        }
    }

    private func select(_ taste: GenreInsights.Taste) {
        withAnimation(reduceMotion ? nil : .smooth(duration: 0.22)) { selectedID = taste.id }
    }

    private func color(_ taste: GenreInsights.Taste) -> Color {
        if taste == gem { return Color(red: 1, green: 0.86, blue: 0.52) }
        return taste.genre.tint.mix(with: .white, by: 0.35)
    }

    private func rating(_ taste: GenreInsights.Taste) -> String {
        taste.averageRating.formatted(.number.precision(.fractionLength(1)))
    }

    private func summary(_ taste: GenreInsights.Taste) -> String {
        String(localized: "\(taste.readCount) livres, \(rating(taste)) sur 5")
    }

    private func detail(_ taste: GenreInsights.Taste) -> some View {
        let accent = color(taste)
        return HStack(spacing: 7) {
            if taste == gem {
                Image(systemName: "sparkles")
                    .font(.title3)
                    .foregroundStyle(accent)
            }
            Text(taste.label)
                .font(.system(.title2, design: .rounded, weight: .bold))
                .foregroundStyle(accent)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            Text("\(taste.readCount) livres")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.white.opacity(0.84))
            Text(rating(taste))
                .font(.system(.title3, design: .rounded, weight: .bold))
                .contentTransition(.numericText())
            Image(systemName: "star.fill")
                .font(.body)
                .foregroundStyle(accent)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.72)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .frame(minHeight: 75)
        .contentShape(.rect)
    }

    private func chart(_ plot: Plot, selected: GenreInsights.Taste) -> some View {
        let focus = plot.point(selected)
        let accent = color(selected)
        let labels = plot.labels(highlight: selected == gem ? selected : nil)
        return ZStack(alignment: .topLeading) {
            Ellipse()
                .fill(.radialGradient(
                    colors: [accent.opacity(0.12), .clear], center: .center, startRadius: 0, endRadius: 140
                ))
                .frame(width: 290, height: 245)
                .position(focus)
                .allowsHitTesting(false)
            axes(plot)
            if selected == gem {
                Path {
                    $0.move(to: CGPoint(x: focus.x, y: -4))
                    $0.addLine(to: CGPoint(x: focus.x, y: focus.y - 21))
                }
                .stroke(accent.opacity(0.8), style: StrokeStyle(lineWidth: 1.4, lineCap: .round, dash: [2, 4]))
            }

            ForEach(tastes) { taste in
                let point = plot.point(taste)
                let active = taste == selected
                Button { select(taste) } label: {
                    bubble(size: plot.diameter(taste), tint: color(taste), active: active)
                        .frame(width: 44, height: 44)
                        .contentShape(.circle)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(taste == gem ? Text("Pépite, \(taste.label)") : Text(taste.label))
                .accessibilityValue(summary(taste))
                .accessibilityAddTraits(active ? .isSelected : [])
                .position(point)
                .zIndex(active ? 1 : 0)

                if let label = labels[taste.id] {
                    Button { select(taste) } label: {
                        Text(label.title)
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(active ? color(taste) : .white)
                            .fixedSize()
                            .padding(.vertical, 4)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityHidden(true)
                    .position(label.center)
                }
            }
        }
    }

    private func axes(_ plot: Plot) -> some View {
        ZStack(alignment: .topLeading) {
            Text("Note").padding(.leading, 20)
            Text("Livres lus")
                .padding(.trailing, 20)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            ForEach(plot.low...5, id: \.self) { value in
                let y = plot.y(Double(value))
                Text(value, format: .number).position(x: 25, y: y)
                rule(from: CGPoint(x: 45, y: y), to: CGPoint(x: plot.width - 20, y: y))
            }
            ForEach(plot.ticks, id: \.self) { count in
                Text(count, format: .number.notation(.compactName))
                    .position(x: plot.x(Double(count)), y: 222)
            }
            let average = plot.y(averageRating)
            rule(from: CGPoint(x: 45, y: average), to: CGPoint(x: plot.width - 20, y: average))
                .opacity(0.9)
            let middle = plot.x(plot.median)
            rule(from: CGPoint(x: middle, y: 21), to: CGPoint(x: middle, y: 207))
        }
        .font(.system(size: 12, weight: .medium))
        .foregroundStyle(.white.opacity(0.65))
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }

    private func rule(from start: CGPoint, to end: CGPoint) -> some View {
        Path { path in
            path.move(to: start)
            path.addLine(to: end)
        }
        .stroke(.white.opacity(0.16), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
    }

    private func bubble(size: CGFloat, tint: Color, active: Bool) -> some View {
        Circle()
            .fill(.radialGradient(
                colors: [tint.opacity(0.42), tint], center: .center, startRadius: 0, endRadius: size * 0.62
            ))
            .overlay {
                ZStack {
                    Circle().strokeBorder(.white.opacity(0.6), lineWidth: 1)
                    Ellipse().fill(.white.opacity(0.8))
                        .frame(width: size * 0.36, height: size * 0.14)
                        .blur(radius: 1.3)
                        .offset(x: -size * 0.12, y: -size * 0.32)
                    Ellipse().fill(.white.opacity(0.75))
                        .frame(width: size * 0.55, height: size * 0.22)
                        .blur(radius: 2)
                        .offset(y: size * 0.32)
                }
                .drawingGroup()
            }
            .frame(width: size, height: size)
            .shadow(color: tint.opacity(0.65), radius: 7)
            .overlay {
                if active { Circle().stroke(tint, lineWidth: 1.5).padding(-4) }
            }
            .scaleEffect(active ? 1.18 : 1)
    }
}

private extension TasteMap {
    struct Plot {
        typealias Taste = GenreInsights.Taste
        let tastes: [Taste]
        let width: CGFloat
        let low: Int
        let high: Int
        let median: Double

        init(tastes: [Taste], average: Double, width: CGFloat) {
            self.tastes = tastes
            self.width = width
            let counts = tastes.map(\.readCount).sorted()
            high = (counts.last ?? 1) + 1
            // The overall average includes books with no place on the map.
            low = Int(floor(min(3, average, tastes.map(\.averageRating).min() ?? 3)))
            median = Double(counts[(counts.count - 1) / 2] + counts[counts.count / 2]) / 2
        }

        var ticks: [Int] {
            let step = max(1, Int(ceil(Double(high - 1) / (high >= 100 ? 5 : 8))))
            return Array(stride(from: max(2, step), through: high, by: step))
        }

        func x(_ count: Double) -> CGFloat { 45 + (width - 73) * (count - 1) / Double(high - 1) }
        func y(_ rating: Double) -> CGFloat { 33 + 164 * (5 - rating) / Double(5 - low) }

        func point(_ taste: Taste) -> CGPoint {
            CGPoint(x: x(Double(taste.readCount)), y: y(taste.averageRating))
        }

        func diameter(_ taste: Taste) -> CGFloat {
            14 + 14 * CGFloat(taste.readCount) / CGFloat(high)
        }

        /// Keep text clear of neighbours and axes. The menu and the selected
        /// name above the plot also cover long or coincident subgenres.
        struct Label {
            let title: String
            let center: CGPoint
        }

        func labels(highlight: Taste?) -> [Taste.ID: Label] {
            let bounds = CGRect(x: 38, y: 16, width: width - 49, height: 192)
            var occupied = tastes.map { taste in
                let center = point(taste)
                let radius = diameter(taste) * 0.59 + 5
                return CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
            }
            let font = UIFont.systemFont(ofSize: 13, weight: .semibold)
            var labels = [Taste.ID: Label]()
            for taste in tastes.sorted(by: { $0.readCount > $1.readCount }) {
                let name = taste == highlight ? String(localized: "Pépite") : taste.label
                let size = (name as NSString).size(withAttributes: [.font: font])
                let center = point(taste)
                let radius = diameter(taste) * 0.59 + 9
                let dx = size.width / 2 + radius
                let dy = size.height / 2 + radius
                let placements: [(CGFloat, CGFloat)] = [
                    (dx, 0), (-dx, 0), (dx, -5), (-dx, -5), (dx, 5), (-dx, 5),
                    (0, dy), (0, -dy),
                ]
                for offset in placements {
                    let anchor = CGPoint(x: center.x + offset.0, y: center.y + offset.1)
                    let rect = CGRect(
                        x: anchor.x - size.width / 2, y: anchor.y - size.height / 2,
                        width: size.width, height: size.height
                    )
                    if bounds.contains(rect), !occupied.contains(where: { $0.intersects(rect) }) {
                        occupied.append(rect.insetBy(dx: -1, dy: -1))
                        labels[taste.id] = Label(title: name, center: anchor)
                        break
                    }
                }
            }
            return labels
        }
    }
}

#Preview {
    TasteMap(
        tastes: GenreInsights.preview.tastes,
        averageRating: GenreInsights.preview.averageRating ?? 4,
        gem: GenreInsights.preview.gem
    )
    .padding(.horizontal, 20)
    .background(.black)
    .environment(\.colorScheme, .dark)
}

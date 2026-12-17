#if WIDGET_EXTENSION || DEBUG
import SwiftUI

struct StatisticsWidget: View {
    let entry: ShelfEntry
    let shelf: WidgetShelf

    private var year: String { String(shelf.year) }

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            switch entry.variation {
            case .a:
                Label("Livres lus", systemImage: "book").font(.caption.bold()).foregroundStyle(.pink)
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(shelf.read.formatted()).font(.system(size: 44, weight: .bold, design: .rounded))
                    Text("en \(year)").font(.caption.bold()).foregroundStyle(.secondary)
                }
                if !shelf.months.isEmpty || shelf.read == 0 { bars }
            case .b:
                if shelf.finished.isEmpty {
                    Image(systemName: "books.vertical").font(.largeTitle).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    VStack(spacing: 3) {
                        ForEach(0..<3, id: \.self) { row in
                            HStack(spacing: 3) {
                                ForEach(0..<6, id: \.self) { column in
                                    thumbnail(row * 6 + column)
                                }
                            }
                        }
                    }
                }
                Text("\(shelf.read) livres en \(year)").font(.subheadline.bold()).frame(maxWidth: .infinity)
            case .c:
                Text("Mes lectures de \(year)").font(.headline)
                HStack {
                    metric(shelf.read.formatted(), "livres lus", "book", .pink)
                    Spacer()
                    metric(shelf.pages.formatted(), "pages", "doc.on.doc", .green)
                    Spacer()
                    metric("\(shelf.hours) h", "écoutées", "headphones", .cyan)
                }
                if !shelf.finished.isEmpty {
                    HStack(spacing: 4) {
                        ForEach(0..<10, id: \.self) { thumbnail($0) }
                    }
                }
            }
        }
        .lineLimit(1).minimumScaleFactor(0.65)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(16)
        .background(alignment: .topLeading) {
            if entry.variation == .a {
                Ellipse().fill(.pink.opacity(0.2)).frame(width: 128, height: 85).blur(radius: 28)
            }
        }
    }

    private func metric(_ value: String, _ label: LocalizedStringKey, _ symbol: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(.system(size: 28, weight: .bold, design: .rounded)).foregroundStyle(color)
            Label(label, systemImage: symbol).font(.caption2.bold())
        }
    }

    @ViewBuilder private func thumbnail(_ index: Int) -> some View {
        if shelf.finished.indices.contains(index) { WidgetCover(book: shelf.finished[index], radius: 2) }
        else { RoundedRectangle(cornerRadius: 2).fill(.secondary.opacity(0.08)) }
    }

    private var bars: some View {
        let maxValue = max(1, shelf.months.max() ?? 0)
        return HStack(spacing: 4) {
            ForEach(0..<12, id: \.self) { i in
                let value = shelf.months.indices.contains(i) ? shelf.months[i] : 0
                GeometryReader { proxy in
                    Capsule().fill(.secondary.opacity(0.17))
                        .overlay(alignment: .bottom) {
                            Capsule().fill(.pink).frame(height: proxy.size.height * CGFloat(value) / CGFloat(maxValue))
                        }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Calendar.current.monthSymbols[i])
                .accessibilityValue(value.formatted())
            }
        }
    }
}
#endif

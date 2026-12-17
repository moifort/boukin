#if WIDGET_EXTENSION || DEBUG
import SwiftUI
import WidgetKit

struct ReadingWidget: View {
    let entry: ShelfEntry
    let book: WidgetBook

    var body: some View {
        Group {
            switch entry.variation {
            case .a:
                VStack(alignment: .leading, spacing: 5) {
                    Spacer()
                    if let percent = book.percent {
                        Text("\(percent) %").font(.system(size: 36, weight: .bold, design: .rounded))
                    } else { Text(book.title).font(.headline).lineLimit(2) }
                    if let page = book.page, let total = book.pages, total > page {
                        Text("\(total - page) pages restantes")
                    } else { pageLabel }
                    if let percent = book.percent {
                        WidgetMeter(fraction: Double(percent) / 100).padding(.top, 4)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(16)
                .background {
                    WidgetCover(book: book, radius: 0, blur: entry.frosted)
                    LinearGradient(colors: [.clear, .clear, .black.opacity(0.82)], startPoint: .top, endPoint: .bottom)
                }
            case .b:
                VStack(spacing: 10) {
                    WidgetCover(book: book).aspectRatio(0.65, contentMode: .fit).shadow(radius: 7, y: 5)
                    pageLine
                }
                .padding(15)
                .background { WidgetCover(book: book, radius: 0, backdrop: true) }
                .overlay(alignment: .topTrailing) {
                    Image(systemName: "bookmark.fill").font(.title).foregroundStyle(.red)
                        .padding(.trailing, 16).offset(y: -5)
                }
            case .c:
                HStack(spacing: 14) {
                    WidgetCover(book: book, radius: 0).aspectRatio(0.65, contentMode: .fit)
                    VStack(alignment: .leading, spacing: 5) {
                        Text(book.subtitle).foregroundStyle(.white.opacity(0.82)).lineLimit(1)
                        Text(book.title).font(.title3.bold()).lineLimit(2)
                        Spacer(minLength: 2)
                        pageLine
                        if let percent = book.percent { WidgetMeter(fraction: Double(percent) / 100) }
                        Spacer(minLength: 2)
                        Link(destination: WidgetRoute(.progress, book.id).url) {
                            Label("Progression", systemImage: "bookmark.fill")
                                .font(.subheadline.bold()).frame(maxWidth: .infinity).padding(.vertical, 7)
                                .foregroundStyle(.black).background(.white, in: Capsule())
                        }
                    }
                    .padding(.vertical, 15).padding(.trailing, 15)
                }
                .background { WidgetCover(book: book, radius: 0, backdrop: true) }
            }
        }
        .font(.caption.bold()).minimumScaleFactor(0.72).foregroundStyle(.white)
    }

    private var pageLine: some View {
        HStack {
            pageLabel
            Spacer(minLength: 4)
            if let percent = book.percent { Text("\(percent) %") }
        }
        .lineLimit(1)
    }

    @ViewBuilder private var pageLabel: some View {
        if let page = book.page {
            if let pages = book.pages, entry.variation == .c { Text("Page \(page) sur \(pages)") }
            else { Text("Page \(page)") }
        } else { Text("En cours") }
    }
}

struct PileWidget: View {
    let entry: ShelfEntry
    let shelf: WidgetShelf
    let first: WidgetBook

    var body: some View {
        switch entry.variation {
        case .a:
            VStack(spacing: 14) {
                ZStack {
                    ForEach(Array(shelf.pile.prefix(3).enumerated()), id: \.element.id) { index, book in
                        let side: CGFloat = index == 1 ? -1 : (index == 2 ? 1 : 0)
                        WidgetCover(book: book)
                            .aspectRatio(0.65, contentMode: .fit)
                            .shadow(color: .black.opacity(0.36), radius: 5, y: 4)
                            .rotationEffect(.degrees(side * 13))
                            .offset(x: side * 29, y: abs(side) * 5)
                            .zIndex(-Double(index))
                    }
                }
                Label("\(shelf.pileCount) à lire", systemImage: "bookmark.fill")
                    .font(.subheadline.bold())
                    .labelStyle(PileLabel())
                    .frame(maxWidth: .infinity)
                    .background { if entry.frosted { WidgetMist(book: first) } }
            }
            .padding(17)
            .background(LinearGradient(colors: [.orange.opacity(0.17), .clear], startPoint: .top, endPoint: .bottom))
        case .b:
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .top) {
                    WidgetCover(book: first).aspectRatio(0.65, contentMode: .fit).rotationEffect(.degrees(-8))
                        .padding(.leading, 6)
                    Spacer()
                    ShuffleWidgetButton()
                }
                Spacer(minLength: 0)
                Text(first.title).font(.subheadline.bold()).lineLimit(3).minimumScaleFactor(0.82)
                Text(first.subtitle).font(.caption).lineLimit(1).foregroundStyle(.secondary)
            }
            .padding(16).foregroundStyle(.white)
            .background { WidgetCover(book: first, radius: 0, backdrop: true) }
        case .c:
            VStack(spacing: 10) {
                HStack {
                    Label("Pile à lire", systemImage: "bookmark.fill").labelStyle(PileLabel()).font(.headline)
                    Spacer()
                    Text("\(shelf.pileCount) livres").foregroundStyle(.secondary).font(.caption.bold())
                }
                WidgetRow(books: shelf.pile)
            }
            .padding(16)
        }
    }
}

private struct PileLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 6) { configuration.icon.foregroundStyle(.orange); configuration.title }
    }
}

struct WidgetRow: View {
    let books: [WidgetBook]
    var destination: WidgetRoute.Destination = .book

    var body: some View {
        HStack(spacing: 8) {
            ForEach(books.prefix(4)) { book in
                Link(destination: WidgetRoute(destination, book.id).url) {
                    WidgetCover(book: book).aspectRatio(0.66, contentMode: .fit)
                        .shadow(color: .black.opacity(0.2), radius: 3, y: 2)
                }
            }
            if books.count < 4 { Spacer(minLength: 0) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct WidgetMist: View {
    let book: WidgetBook
    var body: some View {
        WidgetCover(book: book, radius: 0, backdrop: true)
            .scaleEffect(x: 1.5, y: 4).blur(radius: 14).opacity(0.32)
            .accessibilityHidden(true)
    }
}

struct ShuffleWidgetButton: View {
    var body: some View {
        Button(intent: ShufflePileIntent()) {
            Label("Mélanger la pile", systemImage: "shuffle").labelStyle(.iconOnly)
                .frame(width: 32, height: 32).background(.primary.opacity(0.14), in: Circle())
        }
        .buttonStyle(.plain)
    }
}
#endif

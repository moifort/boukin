#if WIDGET_EXTENSION || DEBUG
import SwiftUI

struct OverviewWidget: View {
    let entry: ShelfEntry
    let shelf: WidgetShelf

    var body: some View {
        VStack(spacing: 0) {
            if let audio = shelf.audio {
                AudioWidget(entry: entry, audio: audio)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background { WidgetCover(book: audio.book, radius: 0, backdrop: true) }
            } else if let book = shelf.reading.first {
                Link(destination: WidgetRoute(.progress, book.id).url) {
                    HStack(spacing: 15) {
                        WidgetCover(book: book).aspectRatio(0.65, contentMode: .fit).shadow(radius: 5, y: 4)
                        VStack(alignment: .leading, spacing: 4) {
                            Label("En cours", systemImage: "book").font(.caption.bold()).foregroundStyle(.secondary)
                            Text(book.title).font(.title2.bold()).lineLimit(2)
                            Text(book.subtitle).font(.subheadline).lineLimit(1)
                            Spacer(minLength: 3)
                            HStack {
                                if let page = book.page, let pages = book.pages { Text("Page \(page) sur \(pages)") }
                                else if let page = book.page { Text("Page \(page)") }
                                else { Text("Progression") }
                                Spacer()
                                if let percent = book.percent { Text("\(percent) %") }
                            }.font(.caption.bold()).lineLimit(1)
                            if let percent = book.percent { WidgetMeter(fraction: Double(percent) / 100) }
                        }.padding(.vertical, 7)
                    }
                    .foregroundStyle(.white).padding(18)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background {
                        WidgetCover(book: book, radius: 0, backdrop: true)
                        WidgetMist(book: book)
                    }.clipped()
                }
            } else {
                Label("Aucune lecture en cours", systemImage: "book")
                    .font(.headline).frame(maxHeight: .infinity)
            }
            VStack(spacing: 5) {
                HStack {
                    Link("Pile à lire", destination: WidgetRoute(.pile).url).font(.headline)
                    Spacer()
                    if shelf.pile.count > 1 { ShuffleWidgetButton() }
                }
                .background { if let first = shelf.pile.first { WidgetMist(book: first) } }
                if shelf.pile.isEmpty { Text("La pile est vide").foregroundStyle(.secondary).frame(maxHeight: .infinity) }
                else { WidgetRow(books: shelf.pile) }
            }
            .padding(.horizontal, 18).padding(.bottom, 17).padding(.top, 9)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }.minimumScaleFactor(0.75)
    }
}

struct DiscoveryWidget: View {
    let entry: ShelfEntry
    let shelf: WidgetShelf
    let choice: WidgetBook

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Découverte du mois", systemImage: "sparkles").font(.headline)
            HStack(spacing: 14) {
                WidgetCover(book: choice).aspectRatio(0.65, contentMode: .fit).shadow(radius: 6, y: 5)
                VStack(alignment: .leading, spacing: 6) {
                    Text(choice.title).font(.title3.bold()).lineLimit(3)
                    Text(choice.subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                    if let reason = choice.reason {
                        Text(reason).font(.footnote).lineLimit(5)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
            if shelf.discoveries.count > 1 {
                Divider().overlay(.white.opacity(0.25))
                HStack(spacing: 10) {
                    Text("Aussi ce mois-ci").font(.subheadline.bold()).frame(width: 74)
                    WidgetRow(books: Array(shelf.discoveries.dropFirst()), destination: .discovery)
                }.frame(height: 76)
            }
        }
        .minimumScaleFactor(0.78).foregroundStyle(.white).padding(18)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { WidgetCover(book: choice, radius: 0, backdrop: true) }
    }
}
#endif

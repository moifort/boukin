#if WIDGET_EXTENSION || DEBUG
import SwiftUI

struct ReleaseWidget: View {
    let entry: ShelfEntry
    let books: [WidgetBook]
    let first: WidgetBook

    private var days: Int {
        let calendar = Calendar(identifier: .gregorian)
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: entry.date),
                                       to: calendar.startOfDay(for: first.date ?? entry.date)).day ?? 0
    }

    private var countdown: Text {
        switch days {
        case 0: Text("Aujourd’hui")
        case 1: Text("Demain")
        default: Text("Dans \(days) jours")
        }
    }

    var body: some View {
        switch entry.variation {
        case .a:
            VStack(alignment: .leading, spacing: 3) {
                Text(first.date ?? entry.date, format: .dateTime.day().month(.abbreviated))
                    .font(.caption.bold()).foregroundStyle(.mint)
                Group {
                    if days == 0 { Text("Jour J") } else { Text("J−\(days)") }
                }
                .font(.system(size: 40, weight: .bold, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.48).frame(maxWidth: 78, alignment: .leading)
                Spacer(minLength: 2)
                Text(first.title).font(.headline).lineLimit(2).minimumScaleFactor(0.75)
                Text(first.subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(16)
            .background {
                if entry.frosted { WidgetMist(book: first).opacity(0.55) }
            }
            .background(alignment: .topTrailing) {
                WidgetCover(book: first).frame(width: 78, height: 120)
                    .rotationEffect(.degrees(11)).offset(x: 12, y: 1)
                    .mask(LinearGradient(colors: [.black, .black, .black, .clear], startPoint: .top, endPoint: .bottom))
            }
        case .b:
            VStack {
                Spacer()
                Label { countdown } icon: { Image(systemName: "calendar") }
                    .font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.75)
            }
            .frame(maxWidth: .infinity).padding(16).foregroundStyle(.white)
            .background {
                WidgetCover(book: first, radius: 0, alignment: .top)
                LinearGradient(colors: [.clear, .clear, .black.opacity(0.88)], startPoint: .top, endPoint: .bottom)
            }
        case .c:
            VStack(spacing: 3) {
                ForEach(books.prefix(3)) { book in
                    Link(destination: WidgetRoute(.release, book.id).url) {
                        HStack(spacing: 10) {
                            if let date = book.date {
                                VStack(spacing: 1) {
                                    Text(date, format: .dateTime.month(.abbreviated))
                                        .font(.caption2.bold()).textCase(.uppercase).foregroundStyle(.pink)
                                    Text(date, format: .dateTime.day()).font(.headline)
                                }.frame(width: 40)
                            }
                            WidgetCover(book: book, radius: 3).frame(width: 25, height: 36)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(book.title).font(.subheadline.bold())
                                Text(book.subtitle).font(.caption2).foregroundStyle(.secondary)
                            }
                            Spacer(minLength: 0)
                            if book.id == first.id { countdown.foregroundStyle(.mint).font(.caption2.bold()) }
                        }.frame(maxHeight: .infinity)
                    }
                }
            }.padding(.horizontal, 15).padding(.vertical, 11).lineLimit(1).minimumScaleFactor(0.72)
        }
    }
}
#endif

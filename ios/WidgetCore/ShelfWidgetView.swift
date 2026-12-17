#if WIDGET_EXTENSION || DEBUG
import SwiftUI
import WidgetKit

enum WidgetVariation: Sendable { case a, b, c }

struct ShelfEntry: TimelineEntry {
    var date: Date
    var kind: ShelfKind
    var variation: WidgetVariation
    var blur = true
    var selected: String?
    var shelf: WidgetShelf?

    var reading: WidgetBook? {
        shelf?.reading.first(where: { $0.id == selected }) ?? shelf?.reading.first
    }
    var frosted: Bool { blur && variation == .a }
}

struct ShelfWidgetView: View {
    let entry: ShelfEntry

    var body: some View {
        Group {
            if let shelf = entry.shelf {
                switch entry.kind {
                case .reading:
                    if let book = entry.reading {
                        ReadingWidget(entry: entry, book: book)
                            .widgetURL(WidgetRoute(.book, book.id).url)
                    } else { empty("Aucune lecture en cours", "book") }
                case .pile:
                    if let first = shelf.pile.first {
                        PileWidget(entry: entry, shelf: shelf, first: first)
                            .widgetURL(entry.variation == .b ? WidgetRoute(.book, first.id).url : WidgetRoute(.pile).url)
                    } else { empty("La pile est vide", "bookmark") }
                case .audio:
                    if let audio = shelf.audio {
                        AudioWidget(entry: entry, audio: audio)
                            .widgetURL(WidgetRoute(.audio, audio.book.id).url)
                    } else { empty("Aucune écoute en cours", "headphones") }
                case .releases:
                    if let first = shelf.releases.first {
                        ReleaseWidget(entry: entry, books: shelf.releases, first: first)
                            .widgetURL(WidgetRoute(.release, first.id).url)
                    } else { empty("Aucune sortie datée", "calendar") }
                case .statistics:
                    StatisticsWidget(entry: entry, shelf: shelf)
                        .widgetURL(WidgetRoute(.statistics).url)
                case .overview:
                    if entry.variation == .a {
                        OverviewWidget(entry: entry, shelf: shelf)
                            .widgetURL(WidgetRoute(.home).url)
                    } else if let choice = shelf.discoveries.first {
                        DiscoveryWidget(entry: entry, shelf: shelf, choice: choice)
                            .widgetURL(WidgetRoute(.discovery, choice.id).url)
                    } else { empty("Aucune découverte ce mois-ci", "sparkles") }
                }
            } else {
                empty("Ouvrez Boukin pour retrouver vos livres.", "books.vertical")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func empty(_ message: LocalizedStringKey, _ symbol: String) -> some View {
        VStack(spacing: 10) {
            Image(systemName: symbol).font(.title2)
            Text(message).font(.subheadline.weight(.semibold)).multilineTextAlignment(.center)
        }
        .padding(16)
        .widgetURL(WidgetRoute(.home).url)
    }
}

/// A clipped second image softens only the area behind the text. A widget is
/// rendered out of process, so it cannot sample the wallpaper underneath it.
struct WidgetCover: View {
    let book: WidgetBook
    var radius: CGFloat = 5
    var blur = false
    var backdrop = false
    var alignment: Alignment = .center

    var body: some View {
        Color.clear.overlay(alignment: alignment) {
            if let data = book.cover, let image = UIImage(data: data) {
                let cover = Image(uiImage: image).resizable().widgetAccentedRenderingMode(.fullColor).scaledToFill()
                if backdrop {
                    cover.scaleEffect(1.4).blur(radius: 22).overlay(.black.opacity(0.52))
                } else {
                    cover.overlay {
                        if blur {
                            cover.blur(radius: 12, opaque: true)
                                .mask(LinearGradient(colors: [.clear, .clear, .black, .black, .black],
                                                     startPoint: .top, endPoint: .bottom))
                        }
                    }
                }
            } else {
                LinearGradient(colors: [.indigo, .black], startPoint: .topLeading, endPoint: .bottomTrailing)
                    .overlay(alignment: .topLeading) {
                        if !backdrop { Text(book.title).font(.caption.bold()).foregroundStyle(.white).padding(6) }
                    }
            }
        }
        .clipShape(.rect(cornerRadius: radius))
        .accessibilityLabel(book.title)
    }
}

struct WidgetMeter: View {
    let fraction: Double
    var body: some View {
        GeometryReader { proxy in
            Capsule().fill(.white.opacity(0.28))
                .overlay(alignment: .leading) {
                    Capsule().fill(.white).frame(width: proxy.size.width * min(max(fraction, 0), 1))
                }
        }
        .frame(height: 5)
    }
}
#endif

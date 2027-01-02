#if DEBUG
import SwiftUI

/// The same content as the extension, at home-screen proportions. Available
/// only on an explicit Debug launch, without changing the app group's library.
struct WidgetGallery: View {
    private static let pages = ["widgets-reading", "widgets-audio", "widgets-stats", "widgets-large"]
    static var requested: Int? {
        pages.firstIndex(where: { ProcessInfo.processInfo.arguments.contains($0) })
    }

    let page: Int
    private let shelf = WidgetShelf.sample(at: .now)
    private let listening = WidgetShelf.sample(at: .now, listening: true)
    private var empty: Bool { ProcessInfo.processInfo.arguments.contains("widgets-empty") }

    var body: some View {
        VStack(spacing: 12) {
            switch page {
            case 0:
                currentReading(audio: false)
                family(.pile, "Pile à lire")
            case 1:
                currentReading(audio: true)
                family(.releases, "Prochaines sorties")
            case 2:
                family(.statistics, "Bilan de lecture")
                card(.overview, .a, audio: true).aspectRatio(0.96, contentMode: .fit)
            default:
                card(.overview, .a).aspectRatio(0.96, contentMode: .fit)
                card(.overview, .b).aspectRatio(0.96, contentMode: .fit)
            }
        }
        .padding(.horizontal, 22)
        .padding(.vertical, 6)
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .environment(\.locale, Locale(identifier: "fr"))
        .preferredColorScheme(ProcessInfo.processInfo.arguments.contains("widgets-light") ? .light : .dark)
    }

    private func currentReading(audio: Bool) -> some View {
        VStack(spacing: 10) {
            Text("Lecture en cours").font(.headline).frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 16) {
                card(.reading, .a, audio: audio).aspectRatio(1, contentMode: .fit)
                Group {
                    if audio { Label("Livre audio", systemImage: "headphones") }
                    else { Label("Livre", systemImage: "book") }
                }
                .font(.subheadline.bold()).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity)
                .aspectRatio(1, contentMode: .fit)
            }
            card(.reading, .c, audio: audio).aspectRatio(2.1, contentMode: .fit)
        }
    }

    private func family(_ kind: ShelfKind, _ title: LocalizedStringKey) -> some View {
        VStack(spacing: 10) {
            Text(title).font(.headline).frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 16) {
                card(kind, .a).aspectRatio(1, contentMode: .fit)
                card(kind, .b).aspectRatio(1, contentMode: .fit)
            }
            card(kind, .c).aspectRatio(2.1, contentMode: .fit)
        }
    }

    private func card(_ kind: ShelfKind, _ variation: WidgetVariation, audio: Bool = false) -> some View {
        Color(uiColor: .secondarySystemGroupedBackground).overlay {
            ShelfWidgetView(entry: ShelfEntry(date: .now, kind: kind, variation: variation,
                                              shelf: empty ? WidgetShelf() : (audio ? listening : shelf)))
        }
        .clipShape(.rect(cornerRadius: 32))
        .allowsHitTesting(false)
    }
}
#endif

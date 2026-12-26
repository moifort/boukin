#if DEBUG
import SwiftUI

/// The first-time bubbles on the pages that show them, for the captures:
/// `tip-author`, `tip-listen`… The real screens on the showcase's shelf, the
/// bubble there at once, nothing remembered. The rest of the showcase never
/// draws one.
struct ShowcaseTips: View {
    static let names: Set<String> = [
        "tip-author", "tip-narrator", "tip-series", "tip-series-allowed", "tip-listen", "tip-long-press",
        "tip-statistics",
        "tip-await-audio-add", "tip-await-audio", "tip-await-translation",
    ]

    let name: String
    /// The pages play nothing, but « Écouter » asks for a player.
    @State private var player = AudiblePlayer()

    var body: some View {
        Group {
            if name == "tip-statistics" {
                // A tab's root, with its own stack.
                HomeScreen(onShowSeries: { _ in }, onShowLibrary: { _ in }, onScan: {}, onScanShelf: {})
            } else if name == "tip-await-audio-add" {
                // A sheet in the app: closed, not gone back from.
                NavigationStack { page }
            } else {
                // Pushed, as the app opens these pages: a back button in the bar.
                NavigationStack(path: .constant([0])) {
                    Color.clear.navigationDestination(for: Int.self) { _ in
                        page.environment(\.detailClosing, .pushed)
                    }
                }
            }
        }
        .environment(player)
        .environment(\.discoveryTips, name == "tip-series-allowed" ? .capturedAllowed : .captured)
    }

    @ViewBuilder private var page: some View {
        switch name {
        case "tip-author":
            AuthorScreen(key: "matt dinniman", name: "Matt Dinniman")
        case "tip-narrator":
            let narrator = Showcase.local("Frédéric Kneip", "Victor Bevine")
            NarratorScreen(key: Showcase.narratorKey(narrator), name: narrator)
        case "tip-series", "tip-series-allowed":
            SeriesScreen(seriesId: "dungeon-crawler-carl")
        case "tip-listen":
            BookScreen(bookId: "cantos-hyperion-3")
        case "tip-long-press":
            BookShelfScreen()
        case "tip-await-audio-add":
            if let suggestion = Showcase.monthlyDiscoveries.suggestions.last {
                SuggestionPage(
                    suggestion: suggestion, shown: suggestion.cover, storeURL: nil, isDescribing: false,
                    choices: DiscoveryChoices(), onChoice: { _, _ in true }
                ) { _ in }
                .discoveryTips([.awaitAudioToAdd])
            }
        case "tip-await-translation":
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: [.book, .audiobook]))
        default:
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: [.audiobook]))
        }
    }

    private static func client(offering formats: [ReleaseFormat]) -> BookClient {
        var client = BookClient.live
        client.offer = { _ in EditionOffer(formats: formats) }
        return client
    }
}
#endif

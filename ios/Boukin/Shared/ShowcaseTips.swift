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
        "tip-await-audio-add", "tip-await-audio", "tip-await-translation", "tip-report-error", "tip-report-error-wish",
        "tip-liked-audio", "tip-liked-print",
        "tip-hide-scan", "tip-hide-shelf", "tip-hide-kindle", "tip-hide-audible", "tip-hide-goodreads",
    ]

    let name: String
    /// The pages play nothing, but « Écouter » asks for a player.
    @State private var player = AudiblePlayer()
    @State private var goodreads = GoodreadsChoices(preview: .preview)

    var body: some View {
        Group {
            switch name {
            case "tip-statistics":
                // A tab's root, with its own stack.
                HomeScreen(onShowSeries: { _ in }, onShowLibrary: { _ in }, onScan: {}, onScanShelf: {})
            case "tip-await-audio-add", "tip-hide-goodreads":
                // A sheet in the app: closed, not gone back from.
                NavigationStack { page }
            // Each brings its own bar.
            case "tip-hide-scan", "tip-hide-shelf", "tip-hide-kindle", "tip-hide-audible":
                page
            default:
                // Pushed, as the app opens these pages: a back button in the bar.
                NavigationStack(path: .constant([0])) {
                    Color.clear.navigationDestination(for: Int.self) { _ in
                        page.environment(\.detailClosing, .pushed)
                    }
                }
            }
        }
        .environment(player)
        .environment(\.discoveryTips, tips)
    }

    private var tips: DiscoveryTips {
        switch name {
        case "tip-series-allowed": .capturedAllowed
        case "tip-liked-audio", "tip-liked-print": .capturedUnderTheFold
        default: .captured
        }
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
        case "tip-hide-scan":
            ScanScreen(session: ScanSession(start: .title("Dune"), client: .preview)) { _ in }
        case "tip-hide-shelf":
            ShelfImportScreen(
                start: .photo(ShelfImportFixtures.photo.jpegData(compressionQuality: 0.8) ?? Data()), onDismiss: {},
                client: .preview
            )
        // They open on the source: "Choisir des livres" leads to the bubble.
        case "tip-hide-kindle":
            KindleImportScreen(onImported: { _ in }, client: .showcase)
        case "tip-hide-audible":
            AudibleImportScreen(onImported: { _ in }, client: .showcase)
        case "tip-hide-goodreads":
            GoodreadsBooksPage(preview: .preview, choices: $goodreads, filter: .all, onDecide: { _ in })
                .discoveryTips([.hideImported])
        case "tip-report-error":
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: []))
        // The menu of a book nobody here holds is another one.
        case "tip-report-error-wish":
            WishScreen(
                wish: Wish.previews[0], client: .preview, discover: .preview, coverClient: .preview,
                influencers: .preview
            )
        // Under the fold: the bubble comes once the page is scrolled to the line.
        case "tip-liked-audio":
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: [], other: .previewAudio))
        case "tip-liked-print":
            BookScreen(bookId: "cantos-hyperion-3", client: Self.client(offering: [], other: .previewPrint))
        case "tip-await-translation":
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: [.book, .audiobook]))
        default:
            BookScreen(bookId: "dungeon-crawler-carl-5", client: Self.client(offering: [.audiobook]))
        }
    }

    private static func client(offering formats: [ReleaseFormat], other: OtherEdition? = nil) -> BookClient {
        var client = BookClient.live
        client.offer = { _ in EditionOffer(formats: formats) }
        client.otherEdition = { _ in other }
        // Its bubble comes on a book liked alone.
        if other != nil {
            let read = client.book
            client.book = { id in
                var book = try await read(id)
                book?.favorite = true
                return book
            }
        }
        return client
    }
}

private extension KindleClient {
    /// A library read, every write refused.
    static let showcase = KindleClient(
        connection: { (.preview, ImportableKindleBook.previews) },
        startSignIn: { _ in throw CancellationError() },
        completeSignIn: { _ in .preview },
        importBooks: { _, _ in [] },
        setAutoSync: { _ in .preview },
        syncNow: { (SyncOutcome(imported: 0, updated: 0), .preview, ImportableKindleBook.previews) },
        disconnect: {}
    )
}

private extension AudibleClient {
    static let showcase = AudibleClient(
        connection: { (account, ShowcaseScreen.audibleBooks) },
        startSignIn: { _ in throw CancellationError() },
        completeSignIn: { _ in account },
        importBooks: { _, _ in [] },
        setAutoSync: { _ in account },
        syncNow: { (SyncOutcome(imported: 0, updated: 0), account, ShowcaseScreen.audibleBooks) },
        disconnect: {}
    )

    private static let account = AudibleAccount(
        marketplace: .fr, connectedAt: .now, lastImportedAt: .now, autoSync: true
    )
}
#endif

import AppIntents
import WidgetKit

struct ShufflePileIntent: AppIntent {
    static let title: LocalizedStringResource = "Mélanger la pile"
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        let count = WidgetFiles.shelf()?.pile.count ?? 0
        if count > 1 {
            let next = (WidgetFiles.offset + Int.random(in: 1..<count)) % count
            UserDefaults(suiteName: WidgetFiles.group)?.set(next, forKey: "pileOffset")
            WidgetCenter.shared.reloadTimelines(ofKind: ShelfKind.pile.identifier)
            WidgetCenter.shared.reloadTimelines(ofKind: ShelfKind.overview.identifier)
        }
        return .result()
    }
}

/// AudioPlaybackIntent executes in Boukin's process, including on a cold start.
struct WidgetPlaybackIntent: AudioPlaybackIntent {
    static let title: LocalizedStringResource = "Contrôler le livre audio"
    static let isDiscoverable = false

    @Parameter(title: "Livre") var asin: String
    @Parameter(title: "Décalage en secondes") var skip: Int

    init() {}
    init(_ asin: String, skip: Int = 0) {
        self.asin = asin
        self.skip = skip
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        WidgetPlayback.control(asin: asin, skip: skip)
        #endif
        return .result()
    }
}

import AppIntents
import SwiftUI
import WidgetKit

@main
struct BoukinWidgets: WidgetBundle {
    var body: some Widget {
        ShelfWidget<ReadingOptions>()
        ShelfWidget<PileOptions>()
        ShelfWidget<ReleaseOptions>()
        ShelfWidget<StatisticsOptions>()
        ShelfWidget<OverviewOptions>()
    }
}

private struct ShelfWidget<Options: ShelfOptions>: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: Options.kind.identifier, intent: Options.self, provider: ShelfProvider<Options>()) { entry in
            ShelfWidgetView(entry: entry)
                .containerBackground(for: .widget) { Color(uiColor: .secondarySystemGroupedBackground) }
                .privacySensitive()
        }
        .configurationDisplayName(Options.name)
        .description(Options.summary)
        .supportedFamilies(Options.kind == .overview ? [.systemLarge] : [.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

private struct ShelfProvider<Options: ShelfOptions>: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ShelfEntry {
        entry(Options(), context, preview: true)
    }

    func snapshot(for configuration: Options, in context: Context) async -> ShelfEntry {
        entry(configuration, context, preview: context.isPreview && WidgetFiles.shelf() == nil)
    }

    func timeline(for configuration: Options, in context: Context) async -> Timeline<ShelfEntry> {
        let start = entry(configuration, context, preview: false)
        let calendar = Calendar(identifier: .gregorian)
        let next = calendar.dateInterval(of: .day, for: start.date)?.end ?? start.date.addingTimeInterval(3600)
        if Options.kind == .releases {
            // Midnight is already in the timeline if iOS defers the next reload.
            let entries = (0..<7).compactMap { offset -> ShelfEntry? in
                guard let date = calendar.date(byAdding: .day, value: offset, to: next) else { return nil }
                var item = start
                item.date = date
                item.shelf = start.shelf?.current(at: date, offset: 0)
                return item
            }
            return Timeline(entries: [start] + entries, policy: .atEnd)
        }
        let showsAudio = Options.kind == .reading || (Options.kind == .overview && start.variation == .a)
        let change = showsAudio && start.shelf?.audio?.playing == true ? min(next, start.date.addingTimeInterval(900)) : next
        return Timeline(entries: [start], policy: .after(change))
    }

    private func entry(_ options: Options, _ context: Context, preview: Bool) -> ShelfEntry {
        let date = Date.now
        let shelf = preview ? WidgetShelf.sample(at: date) : WidgetFiles.shelf()?.current(at: date, offset: WidgetFiles.offset)
        return ShelfEntry(date: date, kind: Options.kind, variation: context.family == .systemMedium ? .c : options.variation,
                          shelf: shelf)
    }
}

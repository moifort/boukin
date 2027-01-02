import SwiftUI

/// The sagas in a rail that scrolls sideways, as every series section draws
/// them — the Library tab, the favourites, an author's page, the home: on two
/// rows once there are four cards to fill them, else on one.
struct SeriesCardRail: View {
    /// One card: the saga's progress, its release tag, what a tap opens.
    struct Card: Identifiable {
        let progress: Dashboard.SeriesProgress
        var tag: String?
        let open: () -> Void
        var id: String { progress.id }
    }

    let cards: [Card]
    /// The page's own margin, inside the rail so the cards scroll to the
    /// edge; zero where the page already pads its rows, as the home does.
    var inset: CGFloat = 20
    /// Larger cards on an iPad; nil follows the device.
    var isLarge: Bool? = nil

    @Environment(\.horizontalSizeClass) private var sizeClass

    static let cardSize = CGSize(width: 200, height: 128)
    /// The same shape, so the cover melts at the same place under the name.
    static let largeCardSize = CGSize(width: 275, height: 176)
    /// Fewer and a second row would stand half empty.
    static let twoRowsFrom = 4

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var size: CGSize { resolvedLarge ? Self.largeCardSize : Self.cardSize }

    init(cards: [Card], inset: CGFloat = 20, isLarge: Bool? = nil) {
        self.cards = cards
        self.inset = inset
        self.isLarge = isLarge
    }

    init(series: [FollowedSeries], onOpen: @escaping (FollowedSeries) -> Void) {
        cards = series.map { saga in Card(progress: saga.progress, tag: saga.releaseTag) { onOpen(saga) } }
    }

    var body: some View {
        ScrollView(.horizontal) {
            LazyHGrid(
                rows: Array(
                    repeating: GridItem(.fixed(size.height), spacing: 13),
                    count: cards.count >= Self.twoRowsFrom ? 2 : 1
                ),
                spacing: 13
            ) {
                ForEach(cards) { card in
                    SeriesShowCard(series: card.progress, tag: card.tag, isCompact: true, onOpen: card.open)
                        .largerText(isOn: resolvedLarge)
                        .frame(width: size.width, height: size.height)
                        .transition(.homeCard)
                }
            }
            .padding(.horizontal, inset)
            .scrollTargetLayout()
        }
        .scrollIndicators(.hidden)
        .scrollTargetBehavior(.viewAligned)
        .scrollClipDisabled()
    }
}

#if DEBUG
#Preview {
    SeriesCardRail(series: SeriesFixtures.followed) { _ in }
        .background(.black)
}
#endif

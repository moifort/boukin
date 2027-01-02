import SwiftUI

/// "Non suivies": the sagas the reader stopped following, as the cards of
/// every saga on "Séries" greyed, under a sentence saying what that means. A tap
/// opens the saga; a long press follows it again.
struct SetAsideSeriesPage: View {
    let series: [FollowedSeries]
    let isLoading: Bool
    let onOpen: (FollowedSeries) -> Void
    let onFollow: (FollowedSeries) -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass
    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }
    private var cardSize: CGSize { isLarge ? SeriesCardRail.largeCardSize : SeriesCardRail.cardSize }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Ces séries ne sont plus suivies : elles n'apparaissent ni dans « Séries à continuer », ni dans les sorties, ni sur l'accueil. Leurs tomes restent dans la bibliothèque.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 20)
                CardGrid(minimumWidth: isLarge ? cardSize.width : 220) {
                    ForEach(series) { saga in
                        SeriesShowCard(series: saga.progress, isCompact: true, isSetAside: true) { onOpen(saga) }
                            .largerText(isOn: isLarge)
                            .frame(height: cardSize.height)
                            .contextMenu {
                                Button("Suivre à nouveau", systemImage: "bell") { onFollow(saga) }
                            }
                    }
                }
                .padding(.horizontal, 20)
            }
            .padding(.vertical, 8)
            .padding(.bottom, 24)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Non suivies")
        .overlay {
            if series.isEmpty, isLoading {
                ProgressView()
            } else if series.isEmpty {
                EmptyState(
                    systemImage: "square.stack",
                    title: "Aucune série",
                    message: "Toutes vos séries sont suivies."
                )
                .transition(.opacity)
            }
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        SetAsideSeriesPage(series: SeriesFixtures.followed, isLoading: false, onOpen: { _ in }, onFollow: { _ in })
    }
}
#endif

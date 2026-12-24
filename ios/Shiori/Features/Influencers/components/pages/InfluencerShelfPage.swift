import SwiftUI

/// Everything the Library's list of influencers can ask for.
enum InfluencerShelfAction {
    case openInfluencer(FollowedInfluencer)
    case openBook(Book)
    case order(InfluencerListOrder)
    case menu(Book, BookQuickAction)
    /// A cover of the wishlist: its page, or off the list.
    case wishlist(WishlistEntryAction)
    case refresh
}

/// The accounts the reader scanned a post of, as the narrators list draws its
/// people: a row per account (its picture and its handle, opening its page),
/// then the books it recommended as posters, the wishlist's after those still
/// to read. Ordered by the pills: the one met
/// last first, or A to Z. Pure and previewable.
struct InfluencerShelfPage: View {
    let influencers: [FollowedInfluencer]
    let order: InfluencerListOrder
    let isLoading: Bool
    let errorMessage: String?
    let onAction: (InfluencerShelfAction) -> Void

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 26) {
                VStack(alignment: .leading, spacing: 12) {
                    RowHeader(title: "Tous les influenceurs", style: .inline).padding(.horizontal, 20)
                    pills
                }
                ForEach(influencers) { influencer in
                    row(influencer)
                }
            }
            .padding(.vertical, 8)
            .padding(.bottom, 24)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Influenceurs")
        .refreshable(until: isLoading) { onAction(.refresh) }
        .overlay {
            if influencers.isEmpty {
                if isLoading {
                    ProgressView()
                } else if let errorMessage {
                    EmptyState.failure("Influenceurs indisponibles", message: errorMessage) { onAction(.refresh) }
                } else {
                    EmptyState(
                        systemImage: "megaphone",
                        title: "Aucun influenceur",
                        message: "Les comptes des captures d’écran scannées apparaîtront ici."
                    )
                    .transition(.opacity)
                }
            }
        }
    }

    private var pills: some View {
        FilterPills(
            pills: InfluencerListOrder.allCases.map { FilterPills.Pill(id: $0.rawValue, label: $0.pillLabel) },
            selected: order.rawValue,
            allLabel: nil
        ) { id in
            if let order = id.flatMap(InfluencerListOrder.init(rawValue:)) { onAction(.order(order)) }
        }
    }

    private func item(_ book: Book) -> PosterRow.Item {
        .init(book: book, label: PosterLabel.of(book, in: .recent))
    }

    private func row(_ influencer: FollowedInfluencer) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { onAction(.openInfluencer(influencer)) } label: {
                HStack(spacing: 10) {
                    InfluencerAvatar(initial: influencer.initial, url: influencer.avatarURL, size: 40)
                    Text(influencer.handle)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                    Image(systemName: "chevron.right")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.secondary)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 20)
            .accessibilityIdentifier("influencer-row")
            PosterRow(
                items: influencer.ahead.map(item)
                    + influencer.wishlist.entries.map { entry in
                        .init(entry, in: .source(.scan)) { onAction(.wishlist($0)) }
                    }
                    + influencer.behind.map(item),
                onOpen: { onAction(.openBook($0)) },
                onMenu: { onAction(.menu($0, $1)) }
            )
            .contentMargins(.horizontal, 20, for: .scrollContent)
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerShelfPage(
            influencers: FollowedInfluencer.previews(order: .recent),
            order: .recent,
            isLoading: false,
            errorMessage: nil
        ) { _ in }
    }
}

#Preview("Nobody yet") {
    NavigationStack {
        InfluencerShelfPage(influencers: [], order: .recent, isLoading: false, errorMessage: nil) { _ in }
    }
}
#endif

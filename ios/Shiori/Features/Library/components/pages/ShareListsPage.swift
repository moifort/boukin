import SwiftUI

/// Everything the share sheet can ask for.
enum ShareListsAction {
    case share
    case retry
    case retryMessage(ShareList)
}

/// The share sheet of the reader's lists: the name of the one in front, its
/// image or its message, the others a swipe away, and one button.
struct ShareListsPage: View {
    /// Nil while they are read; empty when the list asked for holds nothing.
    let lists: [ShareListSummary]?
    /// Bound, not asked for: the carousel and the picker read back what they
    /// just set in the same frame.
    @Binding var selected: ShareList
    @Binding var format: ShareFormat
    var artworks: [ShareList: ShareArtwork] = [:]
    var messages: [ShareList: ShareMessage] = [:]
    var unreadable: Set<ShareList> = []
    /// Why the lists could not be read.
    var errorMessage: String?
    let onAction: (ShareListsAction) async -> Void

    private static let posterWidth: CGFloat = 262
    private static let spacing: CGFloat = 14

    var body: some View {
        VStack(spacing: 16) {
            Text(selected.title)
                .font(.headline)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .contentTransition(.opacity)
                .accessibilityAddTraits(.isHeader)
            if let lists, !lists.isEmpty {
                Picker("Format", selection: $format) {
                    Text("Image").tag(ShareFormat.image)
                    Text("Message").tag(ShareFormat.message)
                }
                .pickerStyle(.segmented)
                .labelsHidden()
                .padding(.horizontal, 20)
                carousel(lists)
                if lists.count > 1 {
                    PageDots(count: lists.count, index: lists.firstIndex { $0.list == selected } ?? 0)
                }
                AsyncButton {
                    await onAction(.share)
                } label: {
                    Text("Partager").frame(maxWidth: .infinity)
                }
                    .buttonStyle(.actionWide)
                    .controlSize(.large)
                    .padding(.horizontal, 20)
                    .accessibilityIdentifier("share-list-send")
            } else {
                nothing.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .padding(.top, 28)
        .frame(maxHeight: .infinity, alignment: .top)
        .animation(.smooth, value: selected)
        .animation(.smooth, value: format)
    }

    // MARK: - Carousel

    private func carousel(_ lists: [ShareListSummary]) -> some View {
        GeometryReader { proxy in
            // A poster whole in the height left, on the smallest phones too;
            // a message across the sheet, whose lines are long.
            let poster = min(Self.posterWidth, proxy.size.height * 9 / 16)
            let width = format == .image ? poster : max(poster, proxy.size.width - 40)
            ScrollViewReader { reader in
                ScrollView(.horizontal) {
                    HStack(spacing: Self.spacing) {
                        ForEach(lists) { summary in
                            card(summary, poster: poster)
                                .frame(width: width, height: poster * 16 / 9)
                                .id(summary.list)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollIndicators(.hidden)
                .contentMargins(.horizontal, max(0, (proxy.size.width - width) / 2), for: .scrollContent)
                .scrollTargetBehavior(.viewAligned)
                .scrollPosition(id: Binding(
                    get: { selected },
                    set: { list in if let list, list != selected { selected = list } }
                ))
                .frame(maxHeight: .infinity)
                // The list the sheet opens on, then the one in front once the
                // cards change width.
                .onAppear { reader.scrollTo(selected, anchor: .center) }
                .onChange(of: format) { reader.scrollTo(selected, anchor: .center) }
            }
        }
        .frame(maxHeight: Self.posterWidth * 16 / 9)
    }

    private func card(_ summary: ShareListSummary, poster: CGFloat) -> some View {
        ZStack {
            switch format {
            case .image:
                SharePoster(summary: summary, artwork: artworks[summary.list] ?? ShareArtwork(), width: poster)
                    .clipShape(.rect(cornerRadius: 20))
                    .overlay {
                        RoundedRectangle(cornerRadius: 20, style: .continuous)
                            .strokeBorder(.white.opacity(0.18), lineWidth: 1)
                    }
                    .transition(.opacity)
            case .message:
                ShareMessageCard(message: messages[summary.list], failed: unreadable.contains(summary.list)) {
                    await onAction(.retryMessage(summary.list))
                }
                .transition(.opacity)
            }
        }
    }

    // MARK: - Nothing to show

    @ViewBuilder private var nothing: some View {
        if lists != nil {
            EmptyState(
                systemImage: selected.symbol, title: LocalizedStringKey(selected.emptyTitle),
                message: "Rien à partager pour l'instant."
            )
        } else if let errorMessage {
            EmptyState.failure("Partage impossible", message: errorMessage) { await onAction(.retry) }
        } else {
            ProgressView()
        }
    }
}

#if DEBUG
#Preview("Image") {
    ShareListsPage(lists: Showcase.shareLists, selected: .constant(.wishlist), format: .constant(.image)) { _ in }
        .frame(height: 680)
}

#Preview("Message, en lecture") {
    ShareListsPage(lists: Showcase.shareLists, selected: .constant(.loved), format: .constant(.message)) { _ in }
        .frame(height: 680)
}

#Preview("Vide") {
    ShareListsPage(lists: [], selected: .constant(.wishlist), format: .constant(.image)) { _ in }
        .frame(height: 680)
}

#Preview("Échec") {
    ShareListsPage(
        lists: nil, selected: .constant(.wishlist), format: .constant(.image),
        errorMessage: "La connexion a été interrompue."
    ) { _ in }
        .frame(height: 680)
}
#endif

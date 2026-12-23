import SwiftUI

/// Everything an influencer's page can ask for.
enum InfluencerAction {
    case openBook(Book)
    case menu(Book, BookQuickAction)
    case openLink(InfluencerLink)
    case refresh
}

/// The page of an account whose posts recommended books, drawn as a
/// narrator's is: their initial on a slate disc over their first cover
/// blurred, the handle, the networks they were met on and a capsule to each,
/// their figures, then the reader's books they recommended, still to read and
/// read. Pure and previewable.
struct InfluencerDetailPage: View {
    let name: String
    /// Nil until the server answered, or when the reader holds nothing of theirs.
    let page: InfluencerPage?
    let isLoading: Bool
    let errorMessage: String?
    let onAction: (InfluencerAction) async -> Void

    private static let discSize: CGFloat = 160

    var body: some View {
        Group {
            if isLoading && page == nil {
                PersonLoadingHero(name: name, portraitSize: Self.discSize)
                    .transition(.opacity)
            } else if let page {
                content(page)
                    .transition(.opacity)
            } else {
                EmptyState.failure(
                    "Fiche indisponible",
                    message: errorMessage ?? String(localized: "Aucun livre conseillé par \(name) dans votre bibliothèque.")
                ) { await onAction(.refresh) }
            }
        }
        .background(Color(.systemGroupedBackground))
        // The handle stays the page's title for the Back button's history;
        // the hero says it.
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(removing: .title)
        .refreshable { await onAction(.refresh) }
    }

    private func send(_ action: InfluencerAction) {
        Task { await onAction(action) }
    }

    private func content(_ page: InfluencerPage) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                hero(page)
                rail("À lire", books: page.toRead, context: .pile)
                rail("Lus", books: page.read, context: .read)
                if page.recommendedCount == 0 {
                    EmptyState(
                        systemImage: "person.badge.plus",
                        title: "Aucun conseil dans la bibliothèque",
                        verbatim: String(localized: "Les livres conseillés par \(page.handle) et ajoutés à la pile s'affichent ici.")
                    )
                    .frame(maxWidth: .infinity)
                }
            }
            .padding(.bottom, 32)
        }
        // The bar's buttons float over the disc as it scrolls.
        .scrollEdgeEffectHidden(true, for: .top)
        .ignoresSafeArea(edges: .top)
    }

    // MARK: - Hero

    private func hero(_ page: InfluencerPage) -> some View {
        VStack(spacing: 14) {
            monogram(page)
                .shadow(color: .black.opacity(0.4), radius: 18, y: 10)
                .padding(.top, 128)
            VStack(spacing: 4) {
                Text(page.handle)
                    .font(.title.weight(.bold))
                    .multilineTextAlignment(.center)
                    .copyable(page.handle)
                Text(page.networks ?? String(localized: "Conseils"))
                    .font(.subheadline)
                    .foregroundStyle(.heroSecondary)
            }
            .padding(.horizontal, 20)
            if !page.links.isEmpty {
                links(page.links)
                    .padding(.horizontal, 20)
            }
            if page.recommendedCount > 0 {
                figures(page)
                    .padding(.horizontal, 20)
                    .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .background(alignment: .top) {
            CoverBackdrop(url: page.backdropURL, fadeHeight: 240, ground: Color(.systemGroupedBackground))
                .frame(height: 600)
        }
    }

    /// The handle's first letter on the slate disc an author without a
    /// portrait wears.
    private func monogram(_ page: InfluencerPage) -> some View {
        Text(page.initial)
            .font(.system(size: Self.discSize * 0.45, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: Self.discSize, height: Self.discSize)
            .background(
                LinearGradient(
                    colors: [Color(red: 0.23, green: 0.29, blue: 0.35), Color(red: 0.12, green: 0.16, blue: 0.2)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ),
                in: .circle
            )
            .accessibilityHidden(true)
    }

    /// "Voir sur TikTok ↗", one capsule per network that has an address.
    private func links(_ links: [InfluencerLink]) -> some View {
        HStack(spacing: 10) {
            ForEach(links, id: \.self) { link in
                Button {
                    send(.openLink(link))
                } label: {
                    Label(
                        String(localized: "Voir sur \(link.platform.name ?? "")"),
                        systemImage: "arrow.up.right"
                    )
                    .labelStyle(TrailingIconLabelStyle())
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                }
                .buttonStyle(.glass)
            }
        }
    }

    /// Their figures spread across the width: recommended, read, the mean of
    /// the stars, still to read.
    private func figures(_ page: InfluencerPage) -> some View {
        var items: [(value: String, label: String)] = [
            (page.recommendedCount.formatted(), String(localized: "conseils")),
            (page.readCount.formatted(), String(localized: "lus")),
        ]
        if let rating = page.averageRating {
            items.append(("★ \(rating.formatted(.number.precision(.fractionLength(1))))", String(localized: "moyenne")))
        }
        items.append((page.toReadCount.formatted(), String(localized: "à lire")))
        return HStack(alignment: .top) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                VStack(spacing: 2) {
                    Text(item.value)
                        .font(.headline)
                    Text(item.label.localizedUppercase)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: - Rails

    @ViewBuilder
    private func rail(_ title: LocalizedStringKey, books: [Book], context: PosterLabel.Context) -> some View {
        if !books.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                RowHeader(title: title, style: .inline).padding(.horizontal, 20)
                PosterRow(
                    items: books.map { .init(book: $0, label: PosterLabel.of($0, in: context)) },
                    onOpen: { send(.openBook($0)) },
                    onMenu: { book, action in send(.menu(book, action)) }
                )
                .contentMargins(.horizontal, 20, for: .scrollContent)
            }
        }
    }
}

/// The title first, its icon after it: "Voir sur TikTok ↗".
private struct TrailingIconLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 6) {
            configuration.title
            configuration.icon.imageScale(.small)
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerDetailPage(name: "@lecturesdelea", page: .preview, isLoading: false, errorMessage: nil) { _ in }
    }
}

#Preview("Nothing on the shelves") {
    NavigationStack {
        InfluencerDetailPage(name: "@lecturesdelea", page: .previewEmpty, isLoading: false, errorMessage: nil) { _ in }
    }
}

#Preview("Loading") {
    NavigationStack {
        InfluencerDetailPage(name: "@lecturesdelea", page: nil, isLoading: true, errorMessage: nil) { _ in }
    }
}
#endif

import SwiftUI

/// Everything an influencer's page can ask for.
enum InfluencerAction {
    case openBook(Book)
    case menu(Book, BookQuickAction)
    /// A cover of "Liste d'envies": its page, or off the list.
    case wishlist(WishlistEntryAction)
    case openLink(InfluencerLink)
    case refresh
}

/// The page of an account whose posts recommended books, drawn as a
/// narrator's is: their picture (their initial on a slate disc without one)
/// over their first cover blurred, the handle, the networks they post on, two
/// sentences on them, a round button with each network's mark, their figures,
/// then the reader's books they recommended: still to read, in the wishlist,
/// read, dropped.
/// Pure and previewable.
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
                wishlistRail(page.wishlist)
                rail("Lus", books: page.read, context: .read)
                rail("Abandonnés", books: page.dropped, context: .recent)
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
            .animation(.smooth, value: page.wishlist)
        }
        // The bar's buttons float over the disc as it scrolls.
        .scrollEdgeEffectHidden(true, for: .top)
        .ignoresSafeArea(edges: .top)
    }

    // MARK: - Hero

    private func hero(_ page: InfluencerPage) -> some View {
        VStack(spacing: 14) {
            avatar(page)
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
                if let biography = page.biography {
                    Text(biography)
                        .font(.subheadline)
                        .multilineTextAlignment(.center)
                        .lineLimit(3)
                        .padding(.top, 8)
                        .transition(.opacity)
                }
            }
            .padding(.horizontal, 32)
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

    /// Their picture, or their initial until one is found.
    @ViewBuilder
    private func avatar(_ page: InfluencerPage) -> some View {
        if let url = page.avatarURL {
            CoverImage(url: url) { monogram(page) } fallback: { monogram(page) }
                .frame(width: Self.discSize, height: Self.discSize)
                .clipShape(.circle)
                .accessibilityHidden(true)
                .transition(.opacity)
        } else {
            monogram(page)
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

    /// One round glass button per network that has an address, its mark
    /// drawn in the text's colour, its name read by VoiceOver.
    private func links(_ links: [InfluencerLink]) -> some View {
        HStack(spacing: 10) {
            ForEach(links, id: \.self) { link in
                if let logo = link.platform.logo, let name = link.platform.name {
                    Button {
                        send(.openLink(link))
                    } label: {
                        Image(logo)
                            .resizable()
                            .scaledToFit()
                            .frame(width: 20, height: 20)
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.circle)
                    .accessibilityLabel(String(localized: "Ouvrir \(name)"))
                }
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

    /// What they recommended and the reader does not hold yet, drawn as the
    /// wishlist draws its scans: the genre at the foot, greyed while not to
    /// be had.
    @ViewBuilder
    private func wishlistRail(_ wishlist: Wishlist) -> some View {
        if !wishlist.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                RowHeader(title: "Liste d'envies", style: .inline).padding(.horizontal, 20)
                PosterRow(
                    items: wishlist.entries.map { entry in
                        .init(entry, in: .source(.scan)) { send(.wishlist($0)) }
                    }
                ) { _ in }
                    .contentMargins(.horizontal, 20, for: .scrollContent)
            }
            .transition(.opacity)
        }
    }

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

#if DEBUG
#Preview {
    NavigationStack {
        InfluencerDetailPage(name: "@lecturesdelea", page: .preview, isLoading: false, errorMessage: nil) { _ in }
    }
}

#Preview("Not looked up yet") {
    NavigationStack {
        InfluencerDetailPage(name: "@lecturesdelea", page: .previewUnknown, isLoading: false, errorMessage: nil) { _ in }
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

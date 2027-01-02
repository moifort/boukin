import SwiftUI

/// Everything a genre's page can ask for.
enum GenreAction {
    case openBook(Book)
    case menu(Book, BookQuickAction)
    /// « Pile à lire › »: the pile narrowed to the genre.
    case openPile
    case openWinner(AwardWinner)
    /// A popular book's card, as on Découvrir.
    case popular(NewsAction)
    case refresh
}

/// A genre to explore: the reader's own pile in it first, then what its awards
/// crowned, then what readers rate highest, one card under the other. A section
/// is left out when empty, but for the popular books: a page opened to explore
/// says that nothing is there yet.
struct GenrePage: View {
    let genre: BookGenre
    let content: GenreContent
    /// What the cards' buttons made of their books.
    var wished: NewsWishes = []
    let isLoading: Bool
    let errorMessage: String?
    let onAction: (GenreAction) async -> Void

    private func act(_ action: GenreAction) {
        Task { await onAction(action) }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 30) {
                if content.isEmpty, content.offers == nil || errorMessage != nil {
                    waiting
                } else {
                    if !content.pile.isEmpty { pile }
                    if let offers = content.offers {
                        if !offers.winners.isEmpty { prizes(offers.winners) }
                        popular(offers.popular)
                    }
                }
            }
            .padding(.top, 4)
            .padding(.bottom, 32)
            .background(alignment: .top) {
                GenreBackdrop(url: content.backdropURL, tint: genre.tint)
            }
        }
        .background(Color(.systemBackground))
        .navigationTitle(genre.label)
        .refreshable { await onAction(.refresh) }
        .accessibilityIdentifier("genre-page")
    }

    /// Nothing on screen yet: on its way, or refused.
    @ViewBuilder private var waiting: some View {
        if let errorMessage, !isLoading {
            EmptyState.failure("Genre indisponible", message: errorMessage) { await onAction(.refresh) }
                .padding(.top, 60)
        } else {
            ProgressView()
                .frame(maxWidth: .infinity)
                .padding(.top, 120)
        }
    }

    private var pile: some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: "Pile à lire") { act(.openPile) }
                .accessibilityIdentifier("genre-pile")
            PosterRow(
                items: content.pile.map { .init(book: $0, label: PosterLabel.of($0, in: .recent)) },
                onOpen: { act(.openBook($0)) },
                onMenu: { act(.menu($0, $1)) }
            )
            .contentMargins(.horizontal, 20, for: .scrollContent)
        }
    }

    private func prizes(_ winners: [AwardWinner]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: "Primés")
            PosterRow(
                items: winners.map { winner in
                    PosterRow.Item(book: winner.cover, caption: winner.caption) { act(.openWinner(winner)) }
                },
                onOpen: { _ in }
            )
            .contentMargins(.horizontal, 20, for: .scrollContent)
        }
    }

    @ViewBuilder
    private func popular(_ books: [AcclaimedBook]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: books.isEmpty ? "Populaires" : LocalizedStringKey(NewsCardText.popularTitle()))
            Group {
                if books.isEmpty {
                    PendingChartCard()
                } else {
                    CardGrid(spacing: 12, phoneColumns: 1, minimumWidth: 400) {
                        ForEach(books) { book in
                            let card = NewsCard.acclaimed(book)
                            NewsAgendaLead(
                                card: card, isWished: wished.contains(card.key), wishes: wished, namesGenre: false
                            ) { await onAction(.popular($0)) }
                                .transition(.homeCard)
                        }
                    }
                }
            }
            .padding(.horizontal, 20)
        }
    }
}

/// The first cover's colours under the title, tinted with the genre's, running
/// up behind the bar and melting into the page.
private struct GenreBackdrop: View {
    let url: URL?
    let tint: Color

    @Environment(\.colorScheme) private var colorScheme

    private static let height: CGFloat = 860
    /// How far it runs up behind the bar, past an overscroll.
    private static let rise: CGFloat = 300

    var body: some View {
        CoverBackdrop(
            url: url, fadeHeight: 320, ground: Color(.systemBackground), tint: tint.mix(with: .black, by: 0.4)
        )
        .overlay {
            tint.opacity(colorScheme == .light ? 0.16 : 0.38)
                .mask(LinearGradient(
                    stops: [.init(color: .black, location: 0.5), .init(color: .clear, location: 0.95)],
                    startPoint: .top, endPoint: .bottom
                ))
        }
        .frame(height: Self.height)
        .offset(y: -Self.rise)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

#if DEBUG
private struct GenrePagePreview: View {
    var genre = BookGenre.scienceFiction
    var content = GenreContent.preview
    var isLoading = false
    var errorMessage: String?

    var body: some View {
        NavigationStack {
            GenrePage(genre: genre, content: content, isLoading: isLoading, errorMessage: errorMessage) { _ in }
                .scrollAwayBar(genre.label)
        }
    }
}

#Preview("Genre") { GenrePagePreview() }
#Preview("Populaires seuls") { GenrePagePreview(genre: .romance, content: .popularOnly) }
#Preview("Pile seule") { GenrePagePreview(genre: .poetry, content: .pileOnly) }
#Preview("Loading") { GenrePagePreview(content: GenreContent(), isLoading: true) }
#Preview("Failed") { GenrePagePreview(content: GenreContent(), errorMessage: "Le réseau est indisponible.") }
#endif

import SwiftUI

/// A friend's "Liste d'envies", connected: the reader's own wishlist "Livres"
/// — the covers under the month each was wished in, the genre pills, the
/// menu of where they came from — over the friend's wishes, read only: no
/// "Retirer", no "Partager". Where a wish came from is said by kind alone,
/// never the friend or the award it was seen at.
struct FriendWishlistScreen: View {
    let friendId: String
    let friendName: String
    var client: FriendsClient = .live

    @State private var wishlist: Wishlist?
    @State private var errorMessage: String?
    @State private var genre: BookGenre?
    @State private var source: WishlistSource?

    var body: some View {
        let base = wishlist ?? Wishlist()
        let filtered = base.narrowed(source: source)
        let genres = filtered.genres
        WishlistBooksPage(
            title: String(localized: "Livres"),
            months: filtered.narrowed(format: nil, genre: genre).months(),
            genres: genres.count > 1 ? genres : [],
            selectedGenre: genre,
            sources: base.sources,
            selectedSource: source,
            sharesLists: false,
            dropsWishes: false,
            emptyMessage: base.isEmpty
                ? String(localized: "\(friendName) n'a encore aucune envie.") : nil,
            isLoading: wishlist == nil && errorMessage == nil
        ) { action in
            switch action {
            case let .selectGenre(genre): withAnimation(.smooth) { self.genre = genre }
            case let .selectSource(source): withAnimation(.smooth) { self.source = source; self.genre = nil }
            case .refresh: Task { await load() }
            // A friend's wish opens nothing yet, and is never the reader's to drop.
            case .open, .drop, .selectAvailable: break
            }
        }
        .overlay {
            if wishlist == nil {
                if let errorMessage {
                    EmptyState.failure("Liste d'envies indisponible", message: errorMessage) { await load() }
                } else {
                    ProgressView()
                }
            }
        }
        // The list it belongs to under the title, as the reader's own says it.
        .scrollAwayBar(String(localized: "Livres"), subtitle: String(localized: "Liste d'envies"))
        .task { await load() }
    }

    private func load() async {
        do {
            let wishes = try await client.wishes(friendId)
            withAnimation(.smooth) { wishlist = Wishlist(wishes: wishes) }
            errorMessage = nil
        } catch {
            guard !isCancellation(error) else { return }
            errorMessage = reportError(error)
        }
    }
}

#Preview {
    NavigationStack {
        FriendWishlistScreen(friendId: "camille", friendName: "Camille", client: .preview)
    }
    .environment(\.colorScheme, .dark)
}

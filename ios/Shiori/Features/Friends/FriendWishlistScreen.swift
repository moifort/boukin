import SwiftUI

/// A friend's "Liste d'envies", connected: the reader's own wishlist "Livres"
/// — the covers under the month each was wished in, the genre pills, the
/// menu of where they came from — over the friend's wishes, read only: no
/// "Retirer", no "Partager". Where a wish came from is said by kind alone,
/// never the friend or the award it was seen at. A cover opens the book's
/// page, from which the reader takes it for themselves.
///
/// It opens on the wishes it last showed for the friend, refreshed silently;
/// a first opening shows a spinner, never the empty list it has not read yet.
struct FriendWishlistScreen: View {
    let friendId: String
    let friendName: String
    /// The face the friend wears in the bar of a wish's page.
    let friendAvatar: AccountAvatar
    let client: FriendsClient

    @State private var wishlist: Wishlist?
    @State private var errorMessage: String?
    @State private var genre: BookGenre?
    @State private var source: WishlistSource?
    @State private var openedWish: Wish?
    /// Marks the latest load: an earlier one never lands over it.
    @State private var generation = 0

    /// The friend's wishes as last shown, one file per friend.
    private let cache: SnapshotCache<[Wish]>?

    /// - Parameter caching: whether the wishes last shown are kept on disk;
    ///   off in previews.
    init(
        friendId: String, friendName: String, friendAvatar: AccountAvatar,
        client: FriendsClient = .live, caching: Bool = true
    ) {
        self.friendId = friendId
        self.friendName = friendName
        self.friendAvatar = friendAvatar
        self.client = client
        let cache = caching ? SnapshotCache<[Wish]>("friend-wishes-\(friendId)", version: 1) : nil
        self.cache = cache
        _wishlist = State(initialValue: cache?.read().map { Wishlist(wishes: $0) })
    }

    var body: some View {
        let base = wishlist ?? Wishlist()
        let filtered = base.narrowed(source: source)
        WishlistBooksPage(
            title: String(localized: "Livres"),
            months: filtered.narrowed(format: nil, genre: genre).months(),
            genres: filtered.genres.pills(picked: genre),
            selectedGenre: genre,
            sources: base.sources,
            selectedSource: source,
            dropsWishes: false,
            // Said once the list is read: while it loads, the spinner.
            emptyMessage: wishlist?.isEmpty == true
                ? String(localized: "\(friendName) n'a encore aucune envie.") : nil,
            isLoading: wishlist == nil && errorMessage == nil,
            errorMessage: wishlist == nil ? errorMessage : nil
        ) { action in
            switch action {
            case let .selectGenre(genre): withAnimation(.smooth) { self.genre = genre }
            case let .selectSource(source): withAnimation(.smooth) { self.source = source; self.genre = nil }
            case .refresh: Task { await load() }
            case let .open(.wish(wish)): openedWish = wish
            // A friend's list holds no edition awaited, and is never the reader's to drop.
            case .open(.edition), .drop, .selectAvailability, .selectOrder, .openAccount: break
            }
        }
        // The list it belongs to under the title, as the reader's own says it.
        .scrollAwayBar(String(localized: "Livres"), subtitle: String(localized: "Liste d'envies"))
        .pushesDetail(item: $openedWish) { wish in
            FriendWishScreen(wish: wish, friendId: friendId, friendName: friendName, friendAvatar: friendAvatar)
        }
        .task { await load() }
        // A cover picked on a page opened from here is drawn on the way back.
        .reloadsOnWideChange { await load() }
    }

    private func load() async {
        generation += 1
        let requested = generation
        do {
            let wishes = try await client.wishes(friendId)
            guard requested == generation else { return }
            // A first fill over the spinner is not animated; a refresh slides in.
            withAnimation(wishlist == nil ? nil : .smooth) { wishlist = Wishlist(wishes: wishes) }
            errorMessage = nil
            if let cache { Task.detached { cache.write(wishes) } }
        } catch {
            guard !isCancellation(error), requested == generation else { return }
            errorMessage = reportError(error)
        }
    }
}

#Preview {
    NavigationStack {
        FriendWishlistScreen(
            friendId: "camille", friendName: "Camille", friendAvatar: .initials, client: .preview, caching: false
        )
    }
    .environment(\.colorScheme, .dark)
}

import SwiftUI

/// A friend's page, connected: finds them among the friends, loads their
/// statistics and the people they share with, pushes their books, series,
/// pile and wishlist, a cover of their years, a friend they share with the
/// reader. It opens on what it showed last (a snapshot per friend), or on
/// their row of the Amis tab, and refreshes in the background, what changed
/// animating into place. Opened from their row or
/// their avatar's menu in the Amis tab, or from the avatar and name in a
/// friend's book or wish page.
struct FriendScreen: View {
    let friendId: String
    let name: String
    let avatar: AccountAvatar
    var client: FriendsClient = .live

    @State private var friend: Friend?
    @State private var statistics: FriendStatistics?
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var friendsOfFriend: [FriendOfFriend] = []
    @State private var openBook: Book?
    @State private var route: FriendsRoute?
    @State private var openFriend: FriendPageDestination?
    @State private var inviteError: String?
    @State private var resentTrigger = 0
    /// Marks the latest load: an earlier one never lands over it.
    @State private var generation = 0

    /// What the page showed last, its people included.
    private struct Snapshot: Codable, Sendable {
        let friend: Friend
        let statistics: FriendStatistics?
        let friendsOfFriend: [FriendOfFriend]
    }

    private var cache: SnapshotCache<Snapshot> { Self.cache(friendId) }

    private static func cache(_ friendId: String) -> SnapshotCache<Snapshot> {
        SnapshotCache("friend-page-\(friendId)", version: 1)
    }

    /// Drops the page of a friend the reader no longer shares with.
    static func forgetSnapshot(of friendId: String) {
        cache(friendId).forget()
    }

    init(friendId: String, name: String, avatar: AccountAvatar, client: FriendsClient = .live) {
        self.friendId = friendId
        self.name = name
        self.avatar = avatar
        self.client = client
        // Read before the first frame: the page opens on its content, the
        // server's answer follows. With no snapshot, the friend's row of the
        // Amis tab draws the hero and the rows at once.
        if let snapshot = Self.cache(friendId).read() {
            _friend = State(initialValue: snapshot.friend)
            _statistics = State(initialValue: snapshot.statistics)
            _friendsOfFriend = State(initialValue: snapshot.friendsOfFriend)
        } else {
            _friend = State(initialValue: FriendsViewModel.friendsSnapshot.read()?.first { $0.userId == friendId })
        }
    }

    var body: some View {
        FriendDetailPage(
            name: friend?.displayName ?? name,
            avatar: friend?.avatar ?? avatar,
            friend: friend,
            backdropURL: statistics?.years.lazy.flatMap(\.books).compactMap(\.coverURL).first,
            statistics: statistics,
            isLoading: isLoading,
            errorMessage: errorMessage,
            friendsOfFriend: friendsOfFriend
        ) { action in
            switch action {
            case let .openBook(book): openBook = book
            case .refresh: await load()
            case let .openFriend(person):
                guard let userId = person.userId else { return }
                openFriend = FriendPageDestination(friendId: userId, name: person.displayName, avatar: person.avatar)
            case let .inviteFriend(person):
                await invite(person)
            default:
                guard let friend else { return }
                switch action {
                case .openLoved: route = .library(friend.userId, friend.displayName, .loved)
                case .openLibrary: route = .library(friend.userId, friend.displayName, .all)
                case .openSeries: route = .series(friend.userId, friend.displayName)
                case .openPile: route = .pile(friend.userId, friend.displayName)
                case .openWishlist: route = .wishlist(friend)
                default: break
                }
            }
        }
        .task { await load() }
        // A cover picked on a page opened from here is drawn on the way back.
        .reloadsOnWideChange { await load() }
        .sensoryFeedback(.success, trigger: resentTrigger)
        .alert(
            "Invitation non envoyée",
            isPresented: Binding(get: { inviteError != nil }, set: { if !$0 { inviteError = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(inviteError ?? "")
        }
        .navigationDestination(item: $route) { FriendsRouteDestination(route: $0) }
        .pushesDetail(item: $openFriend) { person in
            FriendScreen(friendId: person.friendId, name: person.name, avatar: person.avatar, client: client)
        }
        .pushesDetail(item: $openBook) { book in
            FriendBookScreen(friendId: friendId, bookId: book.id, friendName: friend?.displayName ?? name, seed: book)
        }
    }

    /// Sends the reader's invitation, said under their name at once and taken
    /// back when the server refuses it. Sent again to somebody already invited:
    /// nothing to draw, a success haptic says it left, and a refusal leaves them
    /// invited.
    private func invite(_ person: FriendOfFriend) async {
        guard let userId = person.userId,
              let index = friendsOfFriend.firstIndex(where: { $0.id == person.id }) else { return }
        let resending = friendsOfFriend[index].invited
        if resending {
            resentTrigger += 1
        } else {
            withAnimation(.smooth) { friendsOfFriend[index].invited = true }
        }
        do {
            try await client.inviteFriendOfFriend(friendId, userId)
        } catch {
            guard !isCancellation(error) else { return }
            if !resending {
                withAnimation(.smooth) {
                    if let index = friendsOfFriend.firstIndex(where: { $0.id == person.id }) {
                        friendsOfFriend[index].invited = false
                    }
                }
            }
            inviteError = reportError(error)
        }
    }

    private func load() async {
        generation += 1
        let requested = generation
        // Apart from the page: a failure keeps the rail it showed, or none.
        Task {
            guard let people = try? await client.friendsOf(friendId), requested == generation else { return }
            withAnimation(.smooth) { friendsOfFriend = people }
            saveSnapshot()
        }
        do {
            async let friends = client.friends()
            async let fetchedStatistics = client.statistics(friendId)
            let (allFriends, newStatistics) = try await (friends, fetchedStatistics)
            guard requested == generation else { return }
            withAnimation(.smooth) {
                friend = allFriends.first { $0.userId == friendId }
                statistics = newStatistics
                errorMessage = friend == nil
                    ? String(localized: "Ce lecteur ne partage plus sa bibliothèque avec vous.") : nil
                isLoading = false
            }
            if friend == nil { cache.forget() } else { saveSnapshot() }
            let covers = newStatistics?.years.prefix(2).flatMap { $0.books.compactMap(\.coverURL) } ?? []
            CoverImages.prefetch(Array(covers.prefix(ReadingYearsGrid.coversPrefetched)))
        } catch {
            guard !isCancellation(error), requested == generation else { return }
            // Over the page already drawn, a failure is reported, never shown.
            errorMessage = reportError(error)
            isLoading = false
        }
    }

    /// Keeps what the page shows for its next opening, written off the main actor.
    private func saveSnapshot() {
        guard let friend else { return }
        let snapshot = Snapshot(friend: friend, statistics: statistics, friendsOfFriend: friendsOfFriend)
        let cache = cache
        Task.detached { cache.write(snapshot) }
    }
}

/// Which of a friend's books their "Livres" opens on: every one, one status,
/// the ones they liked — four stars or more, hearts included, what a rail of
/// the Amis tab shows — or their "Coups de cœur" alone.
enum FriendShelfFilter: Hashable {
    case all
    case status(ReadingStatus)
    case liked
    case loved

    var status: ReadingStatus? {
        if case let .status(status) = self { status } else { nil }
    }

    /// The books are kept on their owner's verdict: a few, whatever their
    /// status, with nothing to narrow.
    var verdict: BookMosaicPage.Verdict? {
        switch self {
        case .liked: .liked
        case .loved: .loved
        case .all, .status: nil
        }
    }
}

/// What a friend's rows and rails push: their library, under a filter, their
/// series, pile or wishlist.
enum FriendsRoute: Hashable, Identifiable {
    case library(String, String, FriendShelfFilter)
    case series(String, String)
    case pile(String, String)
    case wishlist(Friend)

    var id: String {
        switch self {
        case let .library(friendId, _, filter): "library-\(friendId)-\(filter)"
        case let .series(friendId, _): "series-\(friendId)"
        case let .pile(friendId, _): "pile-\(friendId)"
        case let .wishlist(friend): "wishlist-\(friend.userId)"
        }
    }

    static func == (left: Self, right: Self) -> Bool { left.id == right.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

/// The screen a `FriendsRoute` pushes.
struct FriendsRouteDestination: View {
    let route: FriendsRoute

    var body: some View {
        switch route {
        case let .library(friendId, name, filter):
            FriendLibraryScreen(friendId: friendId, friendName: name, filter: filter).closesAsPushed()
        case let .series(friendId, name):
            FriendSeriesListScreen(friendId: friendId, friendName: name).closesAsPushed()
        case let .pile(friendId, name):
            FriendLibraryScreen(friendId: friendId, friendName: name, filter: .status(.toRead), opensPile: true)
                .closesAsPushed()
        case let .wishlist(friend):
            FriendWishlistScreen(friendId: friend.userId, friendName: friend.displayName, friendAvatar: friend.avatar)
                .closesAsPushed()
        }
    }
}

/// A friend's page to push: from an avatar's menu or the bar's avatar and name.
struct FriendPageDestination: Identifiable, Hashable {
    let friendId: String
    let name: String
    let avatar: AccountAvatar

    var id: String { friendId }

    static func == (left: Self, right: Self) -> Bool { left.id == right.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

#Preview {
    NavigationStack {
        FriendScreen(friendId: "camille", name: "Camille", avatar: .initials, client: .preview)
    }
}

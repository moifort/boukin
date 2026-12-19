import SwiftUI

/// A friend's page, connected: finds them among the friends, loads their
/// statistics and the people they share with, pushes their books, series,
/// pile and wishlist, a cover of their years, a friend they share with the
/// reader. Opened from their row or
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
    /// back when the server refuses it.
    private func invite(_ person: FriendOfFriend) async {
        guard let userId = person.userId,
              let index = friendsOfFriend.firstIndex(where: { $0.id == person.id }) else { return }
        withAnimation(.smooth) { friendsOfFriend[index].invited = true }
        do {
            try await client.inviteFriendOfFriend(friendId, userId)
        } catch {
            guard !isCancellation(error) else { return }
            withAnimation(.smooth) {
                if let index = friendsOfFriend.firstIndex(where: { $0.id == person.id }) {
                    friendsOfFriend[index].invited = false
                }
            }
            inviteError = reportError(error)
        }
    }

    private func load() async {
        // Apart from the page: a failure leaves the rail out, nothing else.
        Task {
            let people = (try? await client.friendsOf(friendId)) ?? []
            withAnimation(.smooth) { friendsOfFriend = people }
        }
        do {
            async let friends = client.friends()
            async let fetchedStatistics = client.statistics(friendId)
            let (allFriends, newStatistics) = try await (friends, fetchedStatistics)
            withAnimation(.smooth) {
                friend = allFriends.first { $0.userId == friendId }
                statistics = newStatistics
                errorMessage = friend == nil
                    ? String(localized: "Ce lecteur ne partage plus sa bibliothèque avec vous.") : nil
                isLoading = false
            }
            CoverImages.prefetch((newStatistics?.years.prefix(2).flatMap { $0.books.compactMap(\.coverURL) }) ?? [])
        } catch {
            guard !isCancellation(error) else { return }
            errorMessage = reportError(error)
            isLoading = false
        }
    }
}

/// Which of a friend's books their "Livres" opens on: every one, one status,
/// or the ones they love — what a rail of the Amis tab shows.
enum FriendShelfFilter: Hashable {
    case all
    case status(ReadingStatus)
    case loved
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

import SwiftUI

/// Whoever recommended a book, as the page their name opens: the account
/// that posted the screenshot it was scanned from, or a name typed by hand,
/// on an influencer's page; a friend on their own.
enum Recommender: Hashable, Identifiable {
    case account(name: String)
    case friend(FriendPageDestination)

    var id: String {
        switch self {
        case let .account(name): "account-\(name)"
        case let .friend(friend): "friend-\(friend.id)"
        }
    }

    /// The account to ask a picture of; nil for a friend.
    var accountName: String? {
        if case let .account(name) = self { return name }
        return nil
    }

    /// Whoever a name alone stands for, as a book of the library and a scan's review keep it:
    /// the one friend who goes by it, as their avatar is lent to it; an account's page for
    /// anybody else.
    static func named(_ name: String, among friends: [Friend]) -> Self {
        let key = KnownPerson.key(of: name)
        let namesakes = friends.filter { KnownPerson.key(of: $0.firstName ?? "") == key }
        guard !key.isEmpty, namesakes.count == 1, let friend = namesakes.first else { return .account(name: name) }
        return .friend(FriendPageDestination(friendId: friend.userId, name: friend.displayName, avatar: friend.avatar))
    }

    /// The same, a friend's page where the name turns out to be one of theirs.
    func resolved(among friends: [Friend]) -> Self {
        accountName.map { .named($0, among: friends) } ?? self
    }

    /// The friends the Amis tab showed last, there before the server answers.
    @MainActor static var friendsKept: [Friend] { FriendsViewModel.friendsSnapshot.read() ?? [] }
}

extension Wish {
    /// Who recommended it, with a page to open. Nil when nobody did, or for a
    /// friend the wish no longer knows.
    var recommender: Recommender? {
        guard let recommendedBy else { return nil }
        // A name the reader wrote is not the friend the wish came from.
        guard origin == .friend, recommendation?.recommenderName == nil else { return .account(name: recommendedBy) }
        return friendId.map { .friend(FriendPageDestination(friendId: $0, name: recommendedBy, avatar: .initials)) }
    }
}

extension AwaitedEdition {
    /// Who recommended it, with a page to open: the friend whose shelf it was
    /// awaited from, else whom the scan's review named.
    var recommender: Recommender? {
        guard let recommendedBy else { return nil }
        guard source == .friend, recommendation?.recommenderName == nil else { return .account(name: recommendedBy) }
        return .friend(FriendPageDestination(friendId: ownerId, name: recommendedBy, avatar: .initials))
    }
}

/// The picture of the account behind a recommendation, for its bubble. Free:
/// only the account's own page asks the web for one, so it is read again when
/// that page closes. A failure leaves the initial.
@MainActor
@Observable
final class RecommenderPortrait {
    private(set) var url: URL?
    private let client: InfluencersClient
    private var name: String?

    init(client: InfluencersClient = .live) {
        self.client = client
    }

    /// Another name drops the picture at once: never one account's face under
    /// another's name.
    func load(name: String?) async {
        if name != self.name { withAnimation(.smooth) { url = nil } }
        self.name = name
        guard let name, let found = try? await client.portrait(name), name == self.name else { return }
        withAnimation(.smooth) { url = found }
    }
}

extension View {
    /// Pushes the page of whoever recommended the book, and reads their
    /// picture again once it closes.
    func opensRecommender(_ recommender: Binding<Recommender?>, portrait: RecommenderPortrait) -> some View {
        pushesDetail(item: recommender, onClose: { closed in
            guard let name = closed.accountName else { return }
            Task { await portrait.load(name: name) }
        }) { opened in
            switch opened {
            case let .account(name):
                InfluencerScreen(name: name)
            case let .friend(friend):
                FriendScreen(friendId: friend.friendId, name: friend.name, avatar: friend.avatar)
            }
        }
    }
}

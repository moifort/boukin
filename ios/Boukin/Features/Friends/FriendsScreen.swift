import SwiftUI

/// The Amis tab, connected: loads the friends and the rails for the friend
/// picked, opens a book, one friend's library and series, the invitation, and
/// hands the rest to `FriendsPage`.
///
/// The tab opens on what it last showed for the same pick, brought up to date
/// silently underneath.
struct FriendsScreen: View {
    @State private var viewModel: FriendsViewModel
    @State private var openedBook: OpenedBook?
    @State private var route: FriendsRoute?
    @State private var openFriend: FriendPageDestination?
    /// A friend another tab asked for: the page narrowed to them alone, back
    /// at its top.
    @Binding var friendRequest: String?
    /// The friend an invitation just joined: welcomed once they are in the
    /// row, then let go.
    @Binding var welcomedFriend: String?
    /// The invitations waiting, which the tab's badge counts: the root's.
    private let received: ReceivedInvitationsViewModel
    /// Grows when an invitation's alert was tapped: the tab goes back to its
    /// own page, at the top, on the card.
    private let invitationsAsked: Int

    init(
        client: FriendsClient = .live,
        received: ReceivedInvitationsViewModel,
        invitationsAsked: Int = 0,
        friendRequest: Binding<String?> = .constant(nil),
        welcomedFriend: Binding<String?> = .constant(nil)
    ) {
        _viewModel = State(initialValue: FriendsViewModel(client: client))
        self.received = received
        self.invitationsAsked = invitationsAsked
        _friendRequest = friendRequest
        _welcomedFriend = welcomedFriend
    }

    var body: some View {
        // A cover is pushed over the tab on a phone, and set beside it on an
        // unfolded iPhone Duo.
        DetailSplit(item: $openedBook) {
            FriendsPage(
                friends: viewModel.friends,
                selected: viewModel.picked,
                shelf: viewModel.shelf,
                soleFriend: viewModel.soleFriend,
                myShelf: viewModel.myShelf,
                hasNoFriend: viewModel.hasNoFriend,
                isWaiting: !viewModel.hasNoFriend && viewModel.shelf.isEmpty && viewModel.isLoading,
                loadFailed: viewModel.isEmpty ? viewModel.loadFailed : nil,
                isInviting: viewModel.isInviting,
                welcomed: welcomed,
                invitations: received.waiting,
                invitationRefusals: received.refusals,
                returnsToTop: invitationsAsked
            ) { action in
                switch action {
                case let .toggle(friendId): await viewModel.toggle(friendId)
                case let .openBook(entry):
                    openedBook = OpenedBook(
                        bookId: entry.book.id,
                        friendId: entry.friendId,
                        friendName: entry.friendName ?? String(localized: "Un lecteur")
                    )
                case let .openMyBook(book): openedBook = OpenedBook(bookId: book.id, friendId: nil, friendName: "")
                case let .openLibrary(friend, filter): route = .library(friend.userId, friend.displayName, filter)
                case let .openFriend(friend):
                    openFriend = FriendPageDestination(friendId: friend.userId, name: friend.displayName, avatar: friend.avatar)
                case .invite: await viewModel.invite()
                case let .remove(friendId): await viewModel.remove(friendId)
                case let .accept(invitation):
                    guard let friend = await received.accept(invitation) else { return }
                    welcomedFriend = friend.userId
                    NotificationCenter.default.post(name: .boukinDataDidChange, object: nil)
                case let .refuse(invitation): await received.refuse(invitation)
                case let .block(invitation): await received.block(invitation)
                case .refresh:
                    async let invitations: Void = received.load()
                    await viewModel.load()
                    await invitations
                }
            }
            .navigationDestination(item: $route) { route in
                FriendsRouteDestination(route: route)
            }
            .navigationDestination(item: $openFriend) { friend in
                FriendScreen(friendId: friend.friendId, name: friend.name, avatar: friend.avatar).closesAsPushed()
            }
            .pushesPlayerBook()
        } detail: { opened in
            if let friendId = opened.friendId {
                FriendBookScreen(friendId: friendId, bookId: opened.bookId, friendName: opened.friendName)
            } else {
                BookScreen(bookId: opened.bookId)
            }
        }
        .task { await viewModel.loadOnAppear() }
        .onChange(of: friendRequest, initial: true) { _, friendId in
            guard let friendId else { return }
            friendRequest = nil
            returnToRoot()
            Task { await viewModel.show(only: friendId) }
        }
        .onChange(of: invitationsAsked) { returnToRoot() }
        // A friend added or a book taken changes what the rails say: asked
        // again on the next look (deferred while another tab is in front).
        .reloadsOnDataChange { await viewModel.load() }
        .sharesInvitation($viewModel.invitation)
        // The welcome plays once the friend is in the row, which the reload
        // the acceptance asked for brings, and stops after the burst.
        .task(id: welcomed) {
            guard welcomed != nil else { return }
            try? await Task.sleep(for: .seconds(3))
            welcomedFriend = nil
        }
        .alert(
            "Action impossible",
            isPresented: .init(
                get: { errorMessage != nil },
                set: { if !$0 { forgetError() } }
            )
        ) {
            Button("OK", role: .cancel) { forgetError() }
        } message: {
            Text(errorMessage ?? "")
        }
    }

    private var errorMessage: String? { viewModel.errorMessage ?? received.errorMessage }

    private func forgetError() {
        viewModel.errorMessage = nil
        received.errorMessage = nil
    }

    private func returnToRoot() {
        route = nil
        openFriend = nil
        openedBook = nil
    }

    /// The friend to welcome, once they are among the friends shown.
    private var welcomed: String? {
        guard let welcomedFriend, viewModel.friends.contains(where: { $0.userId == welcomedFriend }) else { return nil }
        return welcomedFriend
    }
}

/// A book opened from a cover: a friend's, or the reader's own when the
/// friend is nil.
private struct OpenedBook: Identifiable, Hashable {
    let bookId: String
    let friendId: String?
    let friendName: String

    var id: String { "\(friendId ?? "me")-\(bookId)" }
}

#Preview {
    FriendsScreen(client: .preview, received: ReceivedInvitationsViewModel(client: .preview))
}

import SwiftUI

/// Everything the Amis tab can ask for.
enum FriendsAction {
    case toggle(String)
    case openBook(FriendsShelfEntry)
    case openMyBook(FriendBook)
    /// One friend's "Livres", under what the rail tapped shows.
    case openLibrary(Friend, FriendShelfFilter)
    /// A friend's own page, from their current reading or their avatar's long press.
    case openFriend(Friend)
    case invite
    /// A friend's avatar held, "Retirer" chosen and confirmed.
    case remove(String)
    /// An invitation received, answered from its card.
    case accept(ReceivedInvitation)
    case refuse(ReceivedInvitation)
    case block(ReceivedInvitation)
    case refresh
}

/// The avatars filter the shelves. One friend picked: their readings as a
/// carousel over the rails. Nobody picked: a rail of each friend's latest
/// reading leads the rails.
struct FriendsPage: View {
    let friends: [Friend]
    let selected: String?
    let shelf: FriendsShelf
    /// The one friend whose "Livres" the rails’ titles open.
    let soleFriend: Friend?
    /// The reader's own shelf, for the page without a friend.
    let myShelf: FriendProfile?
    let hasNoFriend: Bool
    let isWaiting: Bool
    let loadFailed: String?
    let isInviting: Bool
    /// The friend an invitation just joined, welcomed in the avatars' row.
    var welcomed: String? = nil
    /// The invitations waiting for the reader's answer, above everything.
    var invitations: [ReceivedInvitation] = []
    var invitationRefusals: [ReceivedInvitation.ID: Int] = [:]
    /// Grows when an invitation's alert was tapped: back to the top, where its
    /// card is.
    var returnsToTop = 0
    let onAction: (FriendsAction) async -> Void

    /// Remember the visible book per pick, including "Tous". A refresh can
    /// reorder or remove books, so positions are entry IDs rather than offsets.
    @State private var positions: [String?: String] = [:]
    @State private var scroll = ScrollPosition()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var readingIndex: Int {
        guard let id = positions[selected] else { return 0 }
        return shelf.reading.firstIndex { $0.id == id } ?? 0
    }

    var body: some View {
        Group {
            if let loadFailed {
                EmptyState.failure("Amis indisponibles", message: loadFailed) {
                    await onAction(.refresh)
                }
            } else if hasNoFriend {
                ScrollView {
                    VStack(spacing: 0) {
                        received.padding(.top, 4)
                        FriendsEmptyInvite(myShelf: myShelf, isInviting: isInviting, onAction: onAction)
                    }
                    .animation(.smooth, value: invitations)
                }
                .scrollPosition($scroll)
            } else {
                content
            }
        }
        .background(Color(.systemBackground))
        .navigationTitle("Amis")
        .scrollAwayBar(String(localized: "Amis")) {
            if !hasNoFriend {
                ScrollBarButton(title: "Inviter", systemImage: "person.badge.plus") {
                    Task { await onAction(.invite) }
                }
            }
        }
        .refreshable { await onAction(.refresh) }
        .onChange(of: returnsToTop) { withAnimation(.smooth) { scroll.scrollTo(edge: .top) } }
        .overlay(alignment: .top) {
            if isWaiting { ProgressView().padding(.top, 120) }
        }
    }

    /// Over the backdrop the page draws under its first rows.
    @ViewBuilder private var received: some View {
        if !invitations.isEmpty {
            ReceivedInvitationRail(invitations: invitations, refusals: invitationRefusals, onAction: onAction)
                .transition(.opacity)
                .zIndex(1)
        }
    }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                // Closer to the faces than the rails are to each other.
                received.padding(.bottom, -10)
                FriendAvatarPicker(
                    items: friends.map { .init(id: $0.userId, name: $0.displayName, avatar: $0.avatar) },
                    selected: selected,
                    welcomed: welcomed,
                    onOpen: { id in
                        if let friend = friends.first(where: { $0.userId == id }) {
                            Task { await onAction(.openFriend(friend)) }
                        }
                    },
                    onRemove: { id in Task { await onAction(.remove(id)) } }
                ) { id in Task { await onAction(.toggle(id)) } }
                .accessibilityIdentifier("friends-avatars")
                // Over the rails, so a welcome's confetti fall in front of them.
                .zIndex(1)
                // One friend shown: their readings as a carousel. Every friend
                // shown: a rail of each one's latest reading, with the others.
                if isOne {
                    if !shelf.reading.isEmpty {
                        let index = readingIndex
                        FriendReadingHero(
                            entries: shelf.reading, index: index,
                            owner: friends.first { $0.userId == shelf.reading[index].friendId },
                            onTurn: { positions[selected] = $0 },
                            onOpen: { entry in Task { await onAction(.openBook(entry)) } },
                            onProfile: { friend in Task { await onAction(.openFriend(friend)) } }
                        )
                        .id(selected)
                        .transition(.opacity)
                    } else if let last = shelf.finished.first {
                        FriendLastReadHero(
                            entry: last,
                            owner: friends.first { $0.userId == last.friendId },
                            isOne: isOne,
                            onOpen: { Task { await onAction(.openBook(last)) } },
                            onProfile: { friend in Task { await onAction(.openFriend(friend)) } }
                        )
                        .id(selected)
                        .transition(.opacity)
                    } else if !isWaiting, !friends.isEmpty, !sharesNothing || soleFriend != nil {
                        VStack(spacing: 14) {
                            if !sharesNothing {
                                Label("Aucune lecture en cours", systemImage: "book")
                                    .font(.headline)
                                    .foregroundStyle(.heroSecondary)
                            }
                            if let soleFriend {
                                FriendProfileButton(friend: soleFriend) {
                                    Task { await onAction(.openFriend(soleFriend)) }
                                }
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .transition(.opacity)
                    }
                }
                if sharesNothing {
                    nothingShared
                        .padding(.top, 60)
                        .transition(.opacity)
                } else {
                    rails
                }
            }
            .padding(.top, 4)
            .padding(.bottom, 32)
            .animation(reduceMotion ? nil : .smooth, value: selected)
            .animation(.smooth, value: sharesNothing)
            .animation(.smooth, value: invitations)
            .background(alignment: .top) {
                CoverBackdrop(
                    url: backdropBook?.coverURL,
                    fadeHeight: 160,
                    ground: Color(.systemBackground),
                    tint: backdropBook?.coverGround
                )
                    .frame(height: 760)
                    .offset(y: -300)
                    .animation(reduceMotion ? nil : .smooth, value: backdropBook?.id)
            }
        }
        .scrollPosition($scroll)
    }

    /// One friend shown speaks of them in the singular, every friend in the plural.
    private var isOne: Bool { soleFriend != nil }

    /// Nobody shown shares a single book: what the friends list counts, the
    /// books kept to themselves left out. The rails must be empty too, so a
    /// count that lags never hides books on screen.
    private var sharesNothing: Bool {
        guard shelf.isEmpty, !friends.isEmpty else { return false }
        if let soleFriend { return soleFriend.bookCount == 0 }
        return friends.allSatisfy { $0.bookCount == 0 }
    }

    @ViewBuilder private var nothingShared: some View {
        if let soleFriend {
            EmptyState(
                systemImage: "book.pages",
                title: "Aucun livre",
                verbatim: String(localized: "\(soleFriend.displayName) ne partage encore aucun livre avec vous.")
            )
        } else {
            EmptyState(
                systemImage: "book.pages",
                title: "Aucun livre",
                message: "Vos amis ne partagent encore aucun livre avec vous."
            )
        }
    }

    private var rails: some View {
        FriendShelfRails(
            shelf: shelf, friends: friends, soleFriend: soleFriend,
            reading: isOne ? [] : latestReadings,
            onSeeAll: soleFriend.map { friend in
                { filter in Task { await onAction(.openLibrary(friend, filter)) } }
            }
        ) { entry in
            Task { await onAction(.openBook(entry)) }
        }
    }

    /// Every friend shown: each one's latest reading, the most recently active first.
    private var latestReadings: [FriendsShelfEntry] { shelf.latestReadingPerFriend() }

    /// The colours under the avatars follow the book in view: the one being
    /// read, else the last one finished. Every friend shown: the latest
    /// reading of the friend active last.
    private var backdropBook: Book? {
        if !isOne, let latest = latestReadings.first { return latest.book.book }
        if isOne, !shelf.reading.isEmpty { return shelf.reading[readingIndex].book.book }
        return (shelf.finished.first ?? shelf.liked.first ?? shelf.pile.first)?.book.book
    }
}

#Preview("Every friend") {
    NavigationStack {
        FriendsPage(
            friends: Friend.previews, selected: nil, shelf: .preview, soleFriend: nil, myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

#Preview("An invitation received") {
    NavigationStack {
        FriendsPage(
            friends: Friend.previews, selected: nil, shelf: .preview, soleFriend: nil, myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false,
            invitations: [ReceivedInvitation.previews[0]]
        ) { _ in }
    }
}

#Preview("Several invitations, no friend yet") {
    NavigationStack {
        FriendsPage(
            friends: [], selected: nil, shelf: FriendsShelf(), soleFriend: nil, myShelf: .preview,
            hasNoFriend: true, isWaiting: false, loadFailed: nil, isInviting: false,
            invitations: ReceivedInvitation.previews
        ) { _ in }
    }
}

#Preview("One friend") {
    NavigationStack {
        FriendsPage(
            friends: Friend.previews, selected: "camille", shelf: FriendsShelf.preview.narrowed(to: ["camille"]),
            soleFriend: Friend.previews[0], myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

#Preview("Only friend") {
    NavigationStack {
        FriendsPage(
            friends: [Friend.previews[0]], selected: Friend.previews[0].userId,
            shelf: FriendsShelf.preview.narrowed(to: [Friend.previews[0].userId]),
            soleFriend: Friend.previews[0], myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

#Preview("Friend sharing nothing") {
    NavigationStack {
        FriendsPage(
            friends: Friend.previews + [.sharingNothing], selected: Friend.sharingNothing.userId,
            shelf: FriendsShelf(), soleFriend: .sharingNothing, myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

#Preview("No friend") {
    NavigationStack {
        FriendsPage(
            friends: [], selected: nil, shelf: FriendsShelf(), soleFriend: nil, myShelf: .preview,
            hasNoFriend: true, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

#Preview("Between two books") {
    NavigationStack {
        FriendsPage(
            friends: Friend.previews, selected: "camille",
            shelf: FriendsShelf(finished: FriendsShelf.preview.finished, pile: FriendsShelf.preview.pile),
            soleFriend: Friend.previews[0], myShelf: nil,
            hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { _ in }
    }
}

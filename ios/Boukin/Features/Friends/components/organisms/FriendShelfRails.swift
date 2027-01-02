import SwiftUI

/// The rails below the current reading (every friend shown: their latest
/// readings first): what friends liked, four stars or more and the hearts,
/// what they finished, what waits on their pile. A rail with nothing in it is
/// not drawn. With more than one friend shown, each cover says whose it is.
struct FriendShelfRails: View {
    let shelf: FriendsShelf
    /// Every friend, for the avatar a cover wears.
    let friends: [Friend]
    /// The one friend shown: the rails speak of them in the singular, the corners stay bare.
    let soleFriend: Friend?
    /// Every friend shown: their latest reading each, above the other rails.
    var reading: [FriendsShelfEntry] = []
    /// One friend shown: a rail's title opens their "Livres" on what it shows.
    var onSeeAll: ((FriendShelfFilter) -> Void)? = nil
    let onOpen: (FriendsShelfEntry) -> Void

    private var isOne: Bool { soleFriend != nil }

    var body: some View {
        rail("En cours de lecture", reading, context: .recent, opens: .status(.reading))
        // The foot tells the hearts from the four stars the title holds together.
        rail(soleFriend.map { "\($0.displayName) a aimé" } ?? "Ils ont aimé", shelf.liked, context: .read, opens: .liked)
        rail(isOne ? "Sur sa pile" : "Sur leur pile", shelf.pile, context: .pile, opens: .status(.toRead))
        rail("Terminés récemment", shelf.finished, context: .read, opens: .status(.read))
    }

    @ViewBuilder
    private func rail(
        _ title: LocalizedStringKey, _ entries: [FriendsShelfEntry], context: PosterLabel.Context,
        opens filter: FriendShelfFilter
    ) -> some View {
        if !entries.isEmpty {
            FriendsRail(
                title: title,
                onSeeAll: onSeeAll.map { seeAll in { seeAll(filter) } },
                items: entries.map { entry in
                    FriendsRail.Item(
                        id: entry.id,
                        book: entry.book.book,
                        label: PosterLabel.of(entry.book.book, in: context),
                        friendName: isOne ? nil : (entry.friendName ?? String(localized: "Un lecteur")),
                        friendAvatar: entry.avatar(among: friends)
                    )
                }
            ) { item in
                if let entry = entries.first(where: { $0.id == item.id }) { onOpen(entry) }
            }
        }
    }
}

#Preview("One friend") {
    ScrollView {
        VStack(alignment: .leading, spacing: 30) {
            FriendShelfRails(
                shelf: FriendsShelf.preview.narrowed(to: [Friend.previews[0].userId]),
                friends: Friend.previews, soleFriend: Friend.previews[0], onSeeAll: { _ in }
            ) { _ in }
        }
    }
}

#Preview("Every friend") {
    ScrollView {
        VStack(alignment: .leading, spacing: 30) {
            FriendShelfRails(
                shelf: .preview, friends: Friend.previews, soleFriend: nil,
                reading: FriendsShelf.preview.latestReadingPerFriend()
            ) { _ in }
        }
    }
}

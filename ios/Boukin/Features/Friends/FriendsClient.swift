import Foundation

/// Everything the friends' screens ask of the server, as closures: `.live`
/// goes through `FriendsAPI`, `.preview` answers from the fixtures, and a
/// test builds the one it needs inline.
struct FriendsClient: Sendable {
    var friends: @Sendable () async throws -> [Friend]
    var myShelf: @Sendable () async throws -> FriendProfile
    var libraryPage: @Sendable (
        _ friendId: String, _ filter: FriendShelfFilter, _ format: BookFormat?, _ after: String?
    )
        async throws -> (books: [FriendBook], hasMore: Bool)
    var sagaPage: @Sendable (_ friendId: String, _ state: SeriesState?, _ loved: Bool, _ after: String?)
        async throws -> (sagas: [FriendSaga], hasMore: Bool)
    var book: @Sendable (_ friendId: String, _ bookId: String) async throws -> FriendBook?
    var audio: @Sendable (_ friendId: String, _ bookId: String) async throws -> AudioAvailability?
    var addBook: @Sendable (_ friendId: String, _ bookId: String, CopiedStatus, BookFormat, _ hidden: Bool) async throws -> Void
    var offer: @Sendable (_ friendId: String, _ bookId: String) async throws -> EditionOffer?
    var awaitEdition: @Sendable (_ friendId: String, _ bookId: String, ReleaseFormat) async throws -> AwaitedEdition
    var stopAwaiting: @Sendable (_ editionId: String) async throws -> Void
    var invite: @Sendable () async throws -> FriendInvitation
    var accept: @Sendable (_ code: String) async throws -> Friend
    var remove: @Sendable (_ userId: String) async throws -> Void
    /// Onto the reader's wishlist: the server re-reads the friend's book.
    /// Answers the wish's id, which "Envies" tapped again takes back.
    var wish: @Sendable (_ friendId: String, _ bookId: String, _ format: ReleaseFormat) async throws -> String = { _, _, _ in "" }
    /// A wish taken back, from "Envies" tapped again.
    var removeWish: @Sendable (_ wishId: String) async throws -> Void = { _ in }
    /// The Amis tab's rails for the friends chosen; none means every friend.
    var friendsShelf: @Sendable (_ friendIds: [String]) async throws -> FriendsShelf = { _ in FriendsShelf() }
    /// One friend's wishlist, the latest wished first; empty for somebody no
    /// longer a friend.
    var wishes: @Sendable (_ friendId: String) async throws -> [Wish] = { _ in [] }
    /// One friend's statistics page; nil for somebody no longer a friend.
    var statistics: @Sendable (_ friendId: String) async throws -> FriendStatistics? = { _ in nil }
    /// The people a friend shares with, at the foot of their page.
    var friendsOf: @Sendable (_ friendId: String) async throws -> [FriendOfFriend] = { _ in [] }
    /// Sends the reader's invitation to one of them, by a push.
    var inviteFriendOfFriend: @Sendable (_ friendId: String, _ userId: String) async throws -> Void = { _, _ in }
    /// The invitations waiting for the reader's answer, the latest first.
    var receivedInvitations: @Sendable () async throws -> [ReceivedInvitation] = { [] }
    /// Turns down what somebody sent.
    var refuseInvitation: @Sendable (_ userId: String) async throws -> Void = { _ in }
    /// Takes no more invitations from somebody.
    var block: @Sendable (_ userId: String) async throws -> Void = { _ in }
    /// What the friends said of a friend's book, and the reader's own note.
    var opinions: @Sendable (_ friendId: String, _ bookId: String) async throws -> FriendOpinions = { _, _ in
        FriendOpinions()
    }
    /// The volumes a friend shares of a saga, in reading order, and its
    /// catalogue: the series row of one of their books.
    var sagaVolumes: @Sendable (_ friendId: String, _ seriesId: String) async throws -> FriendSagaShelf = { _, _ in
        FriendSagaShelf(volumes: [])
    }
    /// A story the reader knows and keeps no book of: answers its key, which
    /// `forgetKnown` takes back.
    var tellKnown: @Sendable (KnownStory, KnownAs) async throws -> String = { _, _ in "" }
    var forgetKnown: @Sendable (_ key: String) async throws -> Void = { _ in }
}

/// A saga as a friend holds it: the volumes they share, in reading order, and
/// the saga's catalogue (empty until somebody built it), so the row under one
/// of their books lists every volume, as the saga's screen does.
struct FriendSagaShelf: Sendable {
    var volumes: [Book]
    var spine: [Volume] = []
    var catalogedAt: Date?
    /// The reader's own volumes of it: one the friend lacks opens the
    /// reader's copy, never a page offering to add it again.
    var mine: [Book] = []
}

/// Where a volume the friend lacks leads.
enum FriendLackingVolume: Identifiable {
    /// The reader holds it: their own copy.
    case mine(Book)
    /// Neither holds it: its page, as a book's own saga row opens it.
    case unowned(DiscoveryVolume)

    var id: String {
        switch self {
        case let .mine(book): "mine-\(book.id)"
        case let .unowned(volume): "unowned-\(volume.id)"
        }
    }
}


extension FriendsClient {
    static let live = FriendsClient(
        friends: { try await FriendsAPI.friends() },
        myShelf: { try await FriendsAPI.myShelf() },
        libraryPage: { try await FriendsAPI.libraryPage(friendId: $0, filter: $1, format: $2, after: $3) },
        sagaPage: { try await FriendsAPI.sagaPage(friendId: $0, state: $1, loved: $2, after: $3) },
        book: { try await FriendsAPI.book(friendId: $0, bookId: $1) },
        audio: { try await FriendsAPI.audio(friendId: $0, bookId: $1) },
        addBook: { try await FriendsAPI.addBook(friendId: $0, bookId: $1, status: $2, format: $3, hidden: $4) },
        offer: { try await AwaitedAPI.offer(friendId: $0, bookId: $1) },
        awaitEdition: { try await AwaitedAPI.awaitEdition(friendId: $0, bookId: $1, format: $2) },
        stopAwaiting: { try await AwaitedAPI.stop(id: $0) },
        invite: { try await FriendsAPI.invite() },
        accept: { try await FriendsAPI.accept(code: $0) },
        remove: { try await FriendsAPI.remove(userId: $0) },
        wish: { try await WishlistAPI.wish(friendId: $0, bookId: $1, format: $2).id },
        removeWish: { try await WishlistAPI.remove(id: $0) },
        friendsShelf: { try await FriendsAPI.friendsShelf(friendIds: $0) },
        wishes: { try await FriendsAPI.wishes(friendId: $0) },
        statistics: { try await FriendsAPI.statistics(friendId: $0) },
        friendsOf: { try await FriendsAPI.friendsOf(friendId: $0) },
        inviteFriendOfFriend: { try await FriendsAPI.inviteFriendOfFriend(friendId: $0, userId: $1) },
        receivedInvitations: { try await FriendsAPI.receivedInvitations() },
        refuseInvitation: { try await FriendsAPI.refuseInvitation(from: $0) },
        block: { try await FriendsAPI.block(userId: $0) },
        opinions: { try await BookAPI.friendBookOpinions(friendId: $0, bookId: $1) },
        sagaVolumes: { try await FriendsAPI.sagaVolumes(friendId: $0, seriesId: $1) },
        tellKnown: { try await KnownStoryAPI.tell($0, as: $1) },
        forgetKnown: { try await KnownStoryAPI.forget(key: $0) }
    )

    /// Answers from the fixtures, at once, and accepts every write.
    static let preview = FriendsClient(
        friends: { Friend.previews },
        myShelf: { .preview },
        libraryPage: { _, _, _, _ in (FriendProfile.preview.favorites + FriendProfile.preview.reading, false) },
        sagaPage: { _, _, _, _ in (FriendSaga.previews, false) },
        book: { _, _ in .preview },
        audio: { _, _ in .available },
        addBook: { _, _, _, _, _ in },
        offer: { _, _ in EditionOffer() },
        awaitEdition: { _, _, format in .pending(format: format, of: FriendBook.preview.book) },
        stopAwaiting: { _ in },
        invite: { .preview },
        accept: { _ in Friend.previews[1] },
        remove: { _ in },
        friendsShelf: { ids in FriendsShelf.preview.narrowed(to: ids) },
        wishes: { _ in Wishlist.preview.wishes },
        statistics: { _ in FriendStatistics(dashboard: .preview, years: ReadingYear.preview) },
        friendsOf: { _ in FriendOfFriend.previews },
        receivedInvitations: { ReceivedInvitation.previews },
        opinions: { _, _ in .friendBookPreview },
        sagaVolumes: { _, _ in FriendSagaShelf(volumes: FriendBook.previewSaga, spine: FriendBook.previewSpine) }
    )
}

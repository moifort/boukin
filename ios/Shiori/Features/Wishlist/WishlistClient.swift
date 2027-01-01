import Foundation

struct WishlistClient: Sendable {
    var wishlist: @Sendable () async throws -> Wishlist
    var remove: @Sendable (_ wishId: String) async throws -> Void
    /// Onto the shelf, on the pile or among the books read: the wish then
    /// goes on its own.
    var addBook: @Sendable (BookDraft) async throws -> Void
    var stopAwaiting: @Sendable (_ editionId: String) async throws -> Void
    /// Who recommended a wish and what they said of it; nil forgets them.
    var setRecommendation: @Sendable (_ wishId: String, BookRecommendation?) async throws -> Wish
    /// A story the reader knows and keeps no book of.
    var tellKnown: @Sendable (KnownStory, KnownAs) async throws -> String = { _, _ in "" }
}

extension WishlistClient {
    static let live = WishlistClient(
        wishlist: { try await WishlistAPI.wishlist() },
        remove: { try await WishlistAPI.remove(id: $0) },
        addBook: { _ = try await BookAddition.add($0, source: .manual) },
        stopAwaiting: { try await AwaitedAPI.stop(id: $0) },
        setRecommendation: { try await WishlistAPI.setRecommendation(id: $0, recommendation: $1) },
        tellKnown: { try await KnownStoryAPI.tell($0, as: $1) }
    )

    static let preview = WishlistClient(
        wishlist: { .preview },
        remove: { _ in },
        addBook: { _ in },
        stopAwaiting: { _ in },
        setRecommendation: { id, recommendation in
            var wish = Wish.previews.first { $0.id == id } ?? Wish.previews[0]
            wish.recommendation = recommendation
            return wish
        }
    )

    /// A reader who wishes for nothing yet.
    static let previewEmpty: WishlistClient = {
        var client = preview
        client.wishlist = { Wishlist() }
        return client
    }()
}

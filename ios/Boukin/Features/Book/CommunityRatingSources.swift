import Foundation

extension CommunityRatingSource {
    private static let namedCache = CommunityRatingCache<NamedCommunityRatingKey>()
    private static let ownedCache = CommunityRatingCache<CommunityRatingAsk>()

    /// Any book, named by its title, first author and language: a wish, a
    /// suggestion, a friend's book, a scan being checked.
    static let named = CommunityRatingSource { book in
        try? await namedCache.rating(for: NamedCommunityRatingKey(book: book)) {
            try await BookAPI.publicRating(of: book)
        }
    }

    /// A book of the reader's library: the rating found is written on it.
    static let owned = CommunityRatingSource { book in
        try? await ownedCache.rating(for: CommunityRatingAsk(book: book)) {
            try await BookAPI.publicRating(bookId: book.id)
        }
    }
}

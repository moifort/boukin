import Foundation

/// What a genre's page offers beyond the reader's own books.
struct GenreOffers: Hashable, Sendable {
    /// The latest winners of the genre's awards, none for a genre without any.
    var winners: [AwardWinner] = []
    /// What the genre's store chart acclaims, in the server's order.
    var popular: [AcclaimedBook] = []
}

/// Everything a genre's page draws.
struct GenreContent: Hashable, Sendable {
    /// The reader's pile in the genre, the book added last first.
    var pile: [Book] = []
    /// Nil until the server answered: no chart is only said once known.
    var offers: GenreOffers?

    var isEmpty: Bool {
        pile.isEmpty && (offers?.winners ?? []).isEmpty && (offers?.popular ?? []).isEmpty
    }

    /// The cover whose colours run under the title: the first of the page.
    var backdropURL: URL? {
        pile.first?.coverURL ?? offers?.winners.first?.coverURL ?? offers?.popular.first?.coverURL
    }
}

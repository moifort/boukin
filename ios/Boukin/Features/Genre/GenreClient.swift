import Foundation

/// What a genre's page asks of the server. The two are asked apart, so the
/// pile still shows when the charts do not answer.
struct GenreClient: Sendable {
    /// The books of the genre on the pile, the one added last first.
    var pile: @Sendable (BookGenre) async throws -> [Book]
    var offers: @Sendable (BookGenre) async throws -> GenreOffers
}

extension GenreClient {
    static let live = GenreClient(
        pile: { genre in
            try await LibraryClient.live.wholePile(ShelvesView(genre: genre)).shelfEntries.map(\.book)
        },
        offers: { try await GenreAPI.offers($0) }
    )

    static let preview = GenreClient(
        pile: { _ in GenreContent.preview.pile },
        offers: { _ in GenreContent.preview.offers ?? GenreOffers() }
    )
}

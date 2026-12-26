import Foundation

enum GenreAPI {
    /// The genre's winners and its popular books, in one request.
    static func offers(_ genre: BookGenre) async throws -> GenreOffers {
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.GenreOffersQuery(genre: LibraryAPI.graphQLGenre(genre))
        )
        return GenreOffers(
            winners: data.awardSections.flatMap { AwardSection(fields: $0.fragments.awardSectionFields).winners },
            popular: data.acclaimedBooks.map { AcclaimedBook(fields: $0.fragments.acclaimedBookFields) }
        )
    }
}

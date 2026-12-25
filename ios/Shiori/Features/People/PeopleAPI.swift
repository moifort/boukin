import Foundation

enum PeopleAPI {
    /// Everyone the reader may name on a book.
    static func people() async throws -> [KnownPerson] {
        #if DEBUG
        if Showcase.isOn { return KnownPerson.previews }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.PeopleQuery()
        )
        return data.people.map { person in
            KnownPerson(
                name: person.name,
                recommended: person.recommendedCount,
                gave: person.gaveCount,
                isAccount: person.isAccount,
                avatarHero: person.avatarHero?.rawValue,
                avatarColor: person.avatarColor?.rawValue,
                pictureURL: person.pictureUrl.flatMap(URL.init(string:))
            )
        }
    }
}

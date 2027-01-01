import ApolloAPI
import Foundation

enum KnownStoryAPI {
    /// The reader knows this story and keeps no book of it. Answers its key,
    /// which takes the word back.
    static func tell(_ story: KnownStory, as known: KnownAs) async throws -> String {
        #if DEBUG
        // The showcase reaches no server: any story is told.
        if Showcase.isOn { return "showcase" }
        #endif
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.TellStoryKnownMutation(
                story: ShioriGraphQL.KnownStoryInput(
                    authors: story.authors.filter { !$0.isEmpty },
                    originalTitle: GraphQLHelpers.graphQLNullable(story.originalTitle),
                    series: GraphQLHelpers.graphQLNullable(
                        story.seriesName.map { name in
                            ShioriGraphQL.SeriesPlacementInput(
                                name: name, volume: GraphQLHelpers.graphQLNullable(story.volume)
                            )
                        }
                    ),
                    title: story.title
                ),
                how: .case(known.how.graphQL),
                liked: GraphQLHelpers.graphQLNullable(known.liked)
            )
        )
        return data.tellStoryKnown
    }

    /// Taken back: the story may be offered again.
    static func forget(key: String) async throws {
        #if DEBUG
        if Showcase.isOn { return }
        #endif
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.ForgetKnownStoryMutation(key: key)
        )
    }
}

private extension WayKnown {
    var graphQL: ShioriGraphQL.WayKnown {
        switch self {
        case .read: .read
        case .listened: .listened
        case .watched: .watched
        }
    }
}

import Foundation

/// What the influencer screens ask of the server, as closures: `.live` goes
/// through `InfluencersAPI`, a preview builds the one it needs.
struct InfluencersClient: Sendable {
    /// The page of whoever a recommendation names, answered at once; nil when
    /// the reader holds nothing of theirs.
    var page: @Sendable (_ name: String) async throws -> InfluencerPage?
    /// The same page once the web was asked about them: the AI's slow call.
    var catalogue: @Sendable (_ name: String) async throws -> InfluencerPage?
    /// The Library's list of influencers, every account at once: A to Z when
    /// asked by name, the one met last first otherwise.
    var list: @Sendable (_ order: AuthorListOrder) async throws -> [FollowedInfluencer]
    /// Hearts the account or takes the heart back; answers what is now true.
    var setFavorite: @Sendable (_ name: String, _ favorite: Bool) async throws -> Bool = { $1 }
    /// Writes a correction for every reader; answers the page as it now reads.
    var correct: @Sendable (_ name: String, _ correction: InfluencerCorrection) async throws -> InfluencerPage? = { _, _ in nil }
    /// The pictures the portrait picker offers.
    var portraitChoices: @Sendable (_ name: String) async throws -> [PortraitChoice] = { _ in [] }
    /// The picture a comment wears, as stored: free. Nil before the account's
    /// page was first opened, and for a name typed by hand.
    var portrait: @Sendable (_ name: String) async throws -> URL? = { _ in nil }
}

extension InfluencersClient {
    static let live = InfluencersClient(
        page: { try await InfluencersAPI.page(name: $0, waitForCatalogue: false) },
        catalogue: { try await InfluencersAPI.page(name: $0, waitForCatalogue: true) },
        list: { try await InfluencersAPI.list(order: $0) },
        setFavorite: { try await InfluencersAPI.setFavorite(name: $0, favorite: $1) },
        correct: { try await InfluencersAPI.correct(name: $0, correction: $1) },
        portraitChoices: { try await InfluencersAPI.portraitChoices(name: $0) },
        portrait: { try await InfluencersAPI.portrait(name: $0) }
    )
}

#if DEBUG
extension InfluencersClient {
    /// Answers from the fixtures.
    static let preview = InfluencersClient(
        page: { _ in .preview },
        catalogue: { _ in .preview },
        list: { FollowedInfluencer.previews(order: $0) },
        portrait: { _ in InfluencerPage.preview.avatarURL }
    )
}
#endif

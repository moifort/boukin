import Foundation

/// What the influencer screens ask of the server, as closures: `.live` goes
/// through `InfluencersAPI`, a preview builds the one it needs.
struct InfluencersClient: Sendable {
    /// The page of whoever a recommendation names, answered at once; nil when
    /// the reader holds nothing of theirs.
    var page: @Sendable (_ name: String) async throws -> InfluencerPage?
    /// The same page once the web was asked about them: the AI's slow call.
    var catalogue: @Sendable (_ name: String) async throws -> InfluencerPage?
    /// The Library's list of influencers, in the order asked.
    var list: @Sendable (_ order: InfluencerListOrder) async throws -> [FollowedInfluencer]
}

extension InfluencersClient {
    static let live = InfluencersClient(
        page: { try await InfluencersAPI.page(name: $0, waitForCatalogue: false) },
        catalogue: { try await InfluencersAPI.page(name: $0, waitForCatalogue: true) },
        list: { try await InfluencersAPI.list(order: $0) }
    )
}

#if DEBUG
extension InfluencersClient {
    /// Answers from the fixtures.
    static let preview = InfluencersClient(
        page: { _ in .preview },
        catalogue: { _ in .preview },
        list: { FollowedInfluencer.previews(order: $0) }
    )
}
#endif

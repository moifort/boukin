import Foundation

/// What an influencer's page asks of the server, as closures: `.live` goes
/// through `InfluencersAPI`, a preview builds the one it needs.
struct InfluencersClient: Sendable {
    /// The page of whoever a recommendation names; nil when the reader holds
    /// nothing of theirs.
    var page: @Sendable (_ name: String) async throws -> InfluencerPage?
}

extension InfluencersClient {
    static let live = InfluencersClient(page: { try await InfluencersAPI.page(name: $0) })
}

#if DEBUG
extension InfluencersClient {
    /// Answers from the fixtures.
    static let preview = InfluencersClient(page: { _ in .preview })
}
#endif

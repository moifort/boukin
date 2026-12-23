import Foundation

enum InfluencersAPI {
    /// The page of whoever a recommendation names. Nil when the reader holds
    /// nothing they recommended and never scanned one of their posts.
    static func page(name: String) async throws -> InfluencerPage? {
        #if DEBUG
        if Showcase.isOn { return .preview }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.InfluencerPageQuery(name: name)
        )
        return data.influencer.map(InfluencerPage.init(fields:))
    }
}

private extension InfluencerPage {
    init(fields page: ShioriGraphQL.InfluencerPageQuery.Data.Influencer) {
        self.init(
            handle: page.handle,
            platforms: page.platforms.compactMap { $0.value.map(SocialPlatform.init(_:)) },
            links: page.links.compactMap { link in
                guard let platform = link.platform.value, let url = URL(string: link.url) else { return nil }
                return InfluencerLink(platform: SocialPlatform(platform), url: url)
            },
            recommendedCount: page.recommendedCount,
            readCount: page.readCount,
            toReadCount: page.toReadCount,
            averageRating: page.averageRating,
            toRead: page.toRead.map { $0.fragments.bookSummary.asBook },
            read: page.read.map { $0.fragments.bookSummary.asBook }
        )
    }
}

private extension SocialPlatform {
    init(_ platform: ShioriGraphQL.SocialPlatform) {
        switch platform {
        case .tiktok: self = .tiktok
        case .instagram: self = .instagram
        case .youtube: self = .youtube
        case .x: self = .x
        case .threads: self = .threads
        case .bluesky: self = .bluesky
        case .facebook: self = .facebook
        case .other: self = .other
        }
    }
}

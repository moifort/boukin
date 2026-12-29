import Foundation

enum InfluencersAPI {
    /// The page of whoever a recommendation names. Nil when the reader holds
    /// nothing they recommended and never scanned one of their posts.
    /// `waitForCatalogue` false answers at once, saying when a web lookup is
    /// what comes next.
    static func page(name: String, waitForCatalogue: Bool) async throws -> InfluencerPage? {
        #if DEBUG
        if Showcase.isOn { return .preview }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.InfluencerPageQuery(name: name, waitForCatalogue: .some(waitForCatalogue))
        )
        return data.influencer.map { InfluencerPage(fields: $0.fragments.influencerPageFields) }
    }

    /// The account's picture as stored, for the comment it left on a book.
    static func portrait(name: String) async throws -> URL? {
        #if DEBUG
        if Showcase.isOn { return InfluencerPage.preview.avatarURL }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.InfluencerPortraitQuery(name: name)
        )
        return data.influencer?.avatarUrl.flatMap(URL.init(string:))
    }

    /// Hearts the account, or takes the heart back. Answers what is now true.
    static func setFavorite(name: String, favorite: Bool) async throws -> Bool {
        #if DEBUG
        if Showcase.isOn { return favorite }
        #endif
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.SetInfluencerFavoriteMutation(name: name, favorite: favorite)
        )
        return data.setInfluencerFavorite
    }

    /// Writes the reader's correction, for every reader. Answers the page as
    /// it now reads.
    static func correct(name: String, correction: InfluencerCorrection) async throws -> InfluencerPage {
        let accounts: GraphQLNullable<[ShioriGraphQL.InfluencerAccountInput]> = correction.accounts.map { list in
            .some(list.map { .init(handle: $0.handle, platform: .init($0.platform.graphQL)) })
        } ?? .none
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.CorrectInfluencerMutation(
                name: name,
                biography: AuthorsAPI.nullable(correction.biography),
                accounts: accounts,
                avatarUrl: correction.avatarURL.map { .some($0.absoluteString) } ?? .none
            )
        )
        return InfluencerPage(fields: data.correctInfluencer.fragments.influencerPageFields)
    }

    /// The pictures the reader may give the account: the one drawn now first,
    /// then each network's profile photo.
    static func portraitChoices(name: String) async throws -> [PortraitChoice] {
        #if DEBUG
        if Showcase.isOn { return [] }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.InfluencerPortraitChoicesQuery(name: name)
        )
        return (data.influencerPortraitChoices ?? []).compactMap { choice in
            guard let url = URL(string: choice.url) else { return nil }
            let platform = choice.platform?.value.map(SocialPlatform.init(_:))
            return PortraitChoice(source: platform.map { .network($0) } ?? .web, url: url, isCurrent: choice.isCurrent)
        }
    }

    /// The Library's list of the accounts the reader scanned a post of: A to Z
    /// by name, the one met last first otherwise.
    static func list(order: AuthorListOrder) async throws -> [FollowedInfluencer] {
        #if DEBUG
        if Showcase.isOn { return FollowedInfluencer.previews(order: order) }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.InfluencerListQuery(order: .init(order == .name ? .name : .recent))
        )
        return data.influencers.map { row in
            FollowedInfluencer(
                handle: row.handle,
                platforms: row.platforms.compactMap { $0.value.map(SocialPlatform.init(_:)) },
                avatarURL: row.avatarUrl.flatMap(URL.init(string:)),
                recommendedCount: row.recommendedCount,
                books: row.books.map { $0.fragments.bookSummary.asBook },
                wishlist: Wishlist(
                    wishes: row.wishes.map { Wish(fields: $0.fragments.wishFields) },
                    awaited: row.awaited.map { AwaitedEdition(fields: $0.fragments.awaitedEditionFields) }
                ),
                favorite: row.favorite
            )
        }
    }
}

private extension InfluencerPage {
    init(fields page: ShioriGraphQL.InfluencerPageFields) {
        self.init(
            handle: page.handle,
            platforms: page.platforms.compactMap { $0.value.map(SocialPlatform.init(_:)) },
            links: page.links.compactMap { link in
                guard let platform = link.platform.value, let url = URL(string: link.url) else { return nil }
                return InfluencerLink(platform: SocialPlatform(platform), url: url)
            },
            accounts: page.accounts.compactMap { account in
                account.platform.value.map { InfluencerAccount(platform: SocialPlatform($0), handle: account.handle) }
            },
            favorite: page.favorite,
            isCorrectable: page.correctable,
            biography: page.biography,
            avatarURL: page.avatarUrl.flatMap(URL.init(string:)),
            isAwaitingCatalogue: page.awaitingCatalogue,
            recommendedCount: page.recommendedCount,
            readCount: page.readCount,
            toReadCount: page.toReadCount,
            averageRating: page.averageRating,
            toRead: page.toRead.map { $0.fragments.bookSummary.asBook },
            read: page.read.map { $0.fragments.bookSummary.asBook },
            dropped: page.dropped.map { $0.fragments.bookSummary.asBook },
            wishlist: Wishlist(
                wishes: page.wishes.map { Wish(fields: $0.fragments.wishFields) },
                awaited: page.awaited.map { AwaitedEdition(fields: $0.fragments.awaitedEditionFields) }
            )
        )
    }
}

extension SocialPlatform {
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

extension GraphQLEnum where T == ShioriGraphQL.SocialPlatform {
    /// A network this client does not know yet reads as "other": the book was
    /// still shared, on a network it cannot name.
    var asDomain: SocialPlatform { value.map(SocialPlatform.init(_:)) ?? .other }
}

extension SocialPlatform {
    var graphQL: ShioriGraphQL.SocialPlatform {
        switch self {
        case .tiktok: .tiktok
        case .instagram: .instagram
        case .youtube: .youtube
        case .x: .x
        case .threads: .threads
        case .bluesky: .bluesky
        case .facebook: .facebook
        case .other: .other
        }
    }
}

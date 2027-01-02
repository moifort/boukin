import Foundation

#if DEBUG
extension InfluencerPage {
    /// An account met on TikTok then Instagram: one book on the pile, two read,
    /// one dropped.
    static let preview: InfluencerPage = {
        let day: TimeInterval = 24 * 3600
        let recommendation = BookRecommendation(recommenderName: "@lecturesdelea", comment: nil)
        var pile = Book(
            id: "influencer-pile", title: "Projet Dernière Chance", authors: ["Andy Weir"],
            coverURL: Showcase.cover("projet-derniere-chance"), status: .toRead
        )
        pile.addedAt = Date.now.addingTimeInterval(-21 * day)
        pile.shelvedAt = pile.addedAt
        pile.recommendation = recommendation
        var first = Book(
            id: "influencer-read-1", title: "Station Eleven", authors: ["Emily St. John Mandel"],
            coverURL: Showcase.cover("station-eleven"), status: .read
        )
        first.rating = 5
        first.finishedAt = Date.now.addingTimeInterval(-10 * day)
        first.shelvedAt = first.finishedAt
        first.recommendation = recommendation
        var second = Book(
            id: "influencer-read-2", title: "Hypérion", authors: ["Dan Simmons"],
            coverURL: Showcase.cover("hyperion"), status: .read
        )
        second.rating = 4
        second.finishedAt = Date.now.addingTimeInterval(-40 * day)
        second.shelvedAt = second.finishedAt
        second.recommendation = recommendation
        var dropped = Book(
            id: "influencer-dropped", title: "La Horde du Contrevent", authors: ["Alain Damasio"],
            coverURL: Showcase.cover("horde-du-contrevent"), status: .dropped
        )
        dropped.shelvedAt = Date.now.addingTimeInterval(-60 * day)
        dropped.recommendation = recommendation
        return InfluencerPage(
            handle: "@lecturesdelea",
            platforms: [.tiktok, .instagram],
            links: [
                InfluencerLink(platform: .tiktok, url: URL(string: "https://www.tiktok.com/@lecturesdelea")!),
                InfluencerLink(platform: .instagram, url: URL(string: "https://www.instagram.com/lecturesdelea/")!),
            ],
            accounts: [
                InfluencerAccount(platform: .tiktok, handle: "@lecturesdelea"),
                InfluencerAccount(platform: .instagram, handle: "lecturesdelea"),
            ],
            isCorrectable: true,
            biography: "Fantasy, SF et pavés qui font pleurer. Une critique chaque dimanche, depuis Lyon.",
            avatarURL: Showcase.cover("portrait-lecturesdelea"),
            recommendedCount: 7,
            readCount: 2,
            toReadCount: 1,
            averageRating: 4.5,
            toRead: [pile],
            read: [first, second],
            dropped: [dropped],
            wishlist: .previewRecommended
        )
    }()

    /// Met on a screenshot, not yet looked up on the web: no picture, no words.
    static let previewUnknown: InfluencerPage = {
        var page = InfluencerPage.preview
        page.biography = nil
        page.avatarURL = nil
        page.isAwaitingCatalogue = true
        return page
    }()

    /// Met on a screenshot, nothing of theirs on the shelves yet.
    static let previewEmpty = InfluencerPage(
        handle: "@lecturesdelea", platforms: [.tiktok],
        links: [InfluencerLink(platform: .tiktok, url: URL(string: "https://www.tiktok.com/@lecturesdelea")!)],
        recommendedCount: 0, readCount: 0, toReadCount: 0, averageRating: nil, toRead: [], read: []
    )
}

extension Wish {
    static func recommended(
        _ id: String, _ title: String, _ author: String, _ slug: String, by account: String, daysAgo: Double = 3
    ) -> Wish {
        Wish(
            id: id, title: title, authors: [author], format: .book, language: .fr, seriesName: nil, volume: nil,
            coverURL: Showcase.cover(slug), isbn13: nil, genre: .scienceFiction, origin: .scan,
            originLabel: account, friendId: nil, wishedAt: Showcase.daysAgo(daysAgo)
        )
    }
}

extension Wishlist {
    /// Two books wished for and an edition not announced yet, from one
    /// account's screenshots.
    static let previewRecommended = Wishlist(
        wishes: [
            .recommended("lea-1", "Solaris", "Stanisław Lem", "solaris", by: "@lecturesdelea", daysAgo: 1),
            .recommended("lea-2", "Fondation", "Isaac Asimov", "fondation", by: "@lecturesdelea", daysAgo: 2),
        ],
        awaited: [
            AwaitedEdition(
                id: "lea-3", format: .audiobook, state: .unannounced, title: "Le Problème à trois corps",
                originalTitle: "Le Problème à trois corps", originalLanguage: .fr, authors: ["Liu Cixin"], date: nil,
                coverURL: Showcase.cover("trois-corps"), storeURL: nil, awaitedAt: Showcase.daysAgo(3),
                bookId: nil, ownerId: "me"
            ),
        ]
    )
}

extension FollowedInfluencer {
    /// Three accounts: one looked up with its picture, two without.
    static func previews(order: AuthorListOrder) -> [FollowedInfluencer] {
        let lea = InfluencerPage.preview
        let book = { (id: String, title: String, author: String, slug: String, rating: Double?) -> Book in
            var book = Book(
                id: id, title: title, authors: [author], coverURL: Showcase.cover(slug),
                status: rating == nil ? .toRead : .read
            )
            book.rating = rating
            book.addedAt = Showcase.daysAgo(5)
            book.shelvedAt = book.addedAt
            return book
        }
        let recent = [
            FollowedInfluencer(
                handle: lea.handle, platforms: lea.platforms, avatarURL: lea.avatarURL,
                recommendedCount: lea.recommendedCount, books: lea.toRead + lea.read + lea.dropped,
                wishlist: lea.wishlist, favorite: true
            ),
            FollowedInfluencer(
                handle: "@pagesdemarie", platforms: [.instagram], avatarURL: nil, recommendedCount: 3,
                books: [
                    book("marie-1", "Le Sorceleur", "Andrzej Sapkowski", "sorceleur-01", nil),
                    book("marie-2", "Solaris", "Stanisław Lem", "solaris", 5),
                    book("marie-3", "Hypérion", "Dan Simmons", "hyperion", 3),
                ]
            ),
            FollowedInfluencer(
                handle: "Booktube Hugo", platforms: [.youtube], avatarURL: nil, recommendedCount: 1,
                books: [],
                wishlist: Wishlist(wishes: [
                    .recommended("hugo-1", "Le Problème à trois corps", "Liu Cixin", "trois-corps", by: "Booktube Hugo"),
                ])
            ),
        ]
        switch order {
        case .recent, .loved: return recent
        case .name:
            return recent.sorted {
                $0.handle.trimmingCharacters(in: ["@"])
                    .localizedStandardCompare($1.handle.trimmingCharacters(in: ["@"])) == .orderedAscending
            }
        }
    }
}
#endif

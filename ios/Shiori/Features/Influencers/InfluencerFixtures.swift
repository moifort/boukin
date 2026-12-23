import Foundation

#if DEBUG
extension InfluencerPage {
    /// An account met on TikTok then Instagram: one book on the pile, two read.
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
        return InfluencerPage(
            handle: "@lecturesdelea",
            platforms: [.tiktok, .instagram],
            links: [
                InfluencerLink(platform: .tiktok, url: URL(string: "https://www.tiktok.com/@lecturesdelea")!),
                InfluencerLink(platform: .instagram, url: URL(string: "https://www.instagram.com/lecturesdelea/")!),
            ],
            recommendedCount: 3,
            readCount: 2,
            toReadCount: 1,
            averageRating: 4.5,
            toRead: [pile],
            read: [first, second]
        )
    }()

    /// Met on a screenshot, nothing of theirs on the shelves yet.
    static let previewEmpty = InfluencerPage(
        handle: "@lecturesdelea", platforms: [.tiktok],
        links: [InfluencerLink(platform: .tiktok, url: URL(string: "https://www.tiktok.com/@lecturesdelea")!)],
        recommendedCount: 0, readCount: 0, toReadCount: 0, averageRating: nil, toRead: [], read: []
    )
}
#endif

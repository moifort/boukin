import Foundation
import Testing
@testable import Shiori

@MainActor
struct RecommenderTests {
    private func wish(_ origin: Wish.Origin, label: String?, friendId: String? = nil) -> Wish {
        Wish(
            id: "w", title: "Silo", authors: ["Hugh Howey"], format: .book, language: .fr, seriesName: nil,
            volume: nil, coverURL: nil, isbn13: nil, origin: origin, originLabel: label, friendId: friendId,
            wishedAt: .now
        )
    }

    @Test func aScannedAccountOpensItsPageOnAnAwaitedEditionAsOnAWish() {
        var edition = AwaitedEdition.preview
        edition.recommendedBy = "Franck | Fantasy, LitRPG & SF"
        edition.origin = .scan
        #expect(edition.recommender == .account(name: "Franck | Fantasy, LitRPG & SF"))
        #expect(wish(.scan, label: "@lecturesdelea").recommender == .account(name: "@lecturesdelea"))
    }

    @Test func aFriendOpensTheirOwnPage() {
        var edition = AwaitedEdition.preview
        edition.recommendedBy = "Camille"
        edition.origin = .friend
        #expect(edition.recommender?.id == "friend-\(edition.ownerId)")
        #expect(wish(.friend, label: "Camille", friendId: "c-1").recommender?.id == "friend-c-1")
    }

    // Someone else than the friend at whose place it was seen: never that
    // friend's page under another name.
    @Test func aNameTheReaderWroteWinsOverTheFriendItCameFrom() {
        var edition = AwaitedEdition.preview
        edition.recommendedBy = "Marie"
        edition.origin = .friend
        edition.recommendation = BookRecommendation(recommenderName: "Marie", comment: "Lis-le cet été.")
        #expect(edition.recommender == .account(name: "Marie"))

        var wished = wish(.friend, label: "Camille", friendId: "c-1")
        wished.recommendation = BookRecommendation(recommenderName: "Marie")
        #expect(wished.recommendedBy == "Marie")
        #expect(wished.recommender == .account(name: "Marie"))
        // Words alone leave the friend as who recommended it.
        wished.recommendation = BookRecommendation(comment: "Lis-le cet été.")
        #expect(wished.recommender?.id == "friend-c-1")
    }

    @Test func anyWishMayBeRecommended() {
        var wished = wish(.discovery, label: nil)
        #expect(wished.recommendedBy == nil)
        wished.recommendation = BookRecommendation(recommenderName: "Marie")
        #expect(wished.recommender == .account(name: "Marie"))
    }

    @Test func aNameOnABookOpensTheOneFriendWhoGoesByIt() {
        func friend(_ id: String, _ name: String?) -> Friend { Friend(userId: id, firstName: name, since: .now) }
        let friends = [friend("jc", "Jean-Claude"), friend("g1", "Guillaume"), friend("g2", "Guillaume"), friend("x", nil)]

        #expect(Recommender.named("jean-claude", among: friends).id == "friend-jc")
        // Nothing says which of the two was meant.
        #expect(Recommender.named("Guillaume", among: friends) == .account(name: "Guillaume"))
        #expect(Recommender.named("@lecturesdelea", among: friends) == .account(name: "@lecturesdelea"))
        #expect(Recommender.named(" ", among: friends) == .account(name: " "))
        // A friend picked in a scan's review.
        #expect(Recommender.account(name: "Jean-Claude").resolved(among: friends).id == "friend-jc")
    }

    @Test func nobodyOpensNothing() {
        #expect(wish(.award, label: "Hugo 2012").recommender == nil)
        #expect(wish(.scan, label: nil).recommender == nil)
    }

    @Test func thePictureOfOneAccountNeverStaysUnderAnotherName() async {
        let picture = URL(string: "https://example.com/lea.jpg")!
        let portrait = RecommenderPortrait(client: InfluencersClient(
            page: { _ in nil }, catalogue: { _ in nil }, list: { _ in [] },
            portrait: { $0 == "@lecturesdelea" ? picture : nil }
        ))
        await portrait.load(name: "@lecturesdelea")
        #expect(portrait.url == picture)
        await portrait.load(name: "Marie")
        #expect(portrait.url == nil)
    }
}

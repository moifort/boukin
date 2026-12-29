import Foundation
import Testing
@testable import Shiori

/// « Conseillé par » on a book not yet on the shelf: a wish, an edition
/// awaited.
@MainActor
struct RecommendationOnTheListTests {
    private let advice = BookRecommendation(recommenderName: "Marie", comment: "Lis-le cet été.")

    @Test func aWishTakesTheRecommendationTheReaderWrote() async {
        let viewModel = WishViewModel(wish: Wish.previews[2], client: .preview, discover: .preview)
        #expect(await viewModel.setRecommendation(advice) == nil)
        #expect(viewModel.wish.recommendation == advice)
        #expect(viewModel.wish.recommendedBy == "Marie")

        #expect(await viewModel.setRecommendation(nil) == nil)
        #expect(viewModel.wish.recommendedBy == nil)
    }

    /// The server answers the wish as stored, without the cover picked for its release.
    @Test func aWishKeepsTheRestOfItsPage() async {
        var drawn = Wish.previews[2]
        drawn.genre = .fantasy
        var client = WishlistClient.preview
        client.setRecommendation = { [drawn] _, recommendation in
            var stored = drawn
            stored.genre = nil
            stored.recommendation = recommendation
            return stored
        }
        let viewModel = WishViewModel(wish: drawn, client: client, discover: .preview)
        #expect(await viewModel.setRecommendation(advice) == nil)
        #expect(viewModel.wish.recommendation == advice)
        #expect(viewModel.wish.genre == .fantasy)
    }

    @Test func anEditionAwaitedTakesItAndKeepsTheRestOfItsPage() async {
        var edition = AwaitedEdition.previewFromFriend
        edition.recommendedBy = nil
        let viewModel = AwaitedEditionViewModel(edition: edition, client: .preview)
        #expect(await viewModel.setRecommendation(advice) == nil)
        #expect(viewModel.edition.recommendation == advice)
        #expect(viewModel.edition.recommendedBy == "Marie")
        #expect(viewModel.edition.id == edition.id)
        #expect(viewModel.edition.title == edition.title)
    }

    @Test func aRefusalIsSaidInTheSheetAndChangesNothing() async {
        var wishes = WishlistClient.preview
        wishes.setRecommendation = { _, _ in throw Boom() }
        let wish = WishViewModel(wish: Wish.previews[2], client: wishes, discover: .preview)
        #expect(await wish.setRecommendation(advice) != nil)
        #expect(wish.wish == Wish.previews[2])

        var discover = DiscoverClient.preview
        discover.setRecommendation = { _, _ in throw Boom() }
        let edition = AwaitedEditionViewModel(edition: .preview, client: discover)
        #expect(await edition.setRecommendation(advice) != nil)
        #expect(edition.edition.recommendation == nil)
    }
}

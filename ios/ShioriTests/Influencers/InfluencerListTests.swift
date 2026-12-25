import Foundation
import Testing
@testable import Shiori

/// The Library's list of influencers, on the page and the view model the
/// authors and the narrators share.
@MainActor
struct InfluencerListTests {
    private func account(_ handle: String, favorite: Bool = false) -> FollowedInfluencer {
        FollowedInfluencer(
            handle: handle, platforms: [.tiktok], avatarURL: nil, recommendedCount: 1, books: [], favorite: favorite
        )
    }

    private func client(answering accounts: [FollowedInfluencer]) -> InfluencersClient {
        var client = InfluencersClient.preview
        client.list = { _ in accounts }
        return client
    }

    @Test func theFavouritesAreTheHeartedAccountsAlone() async {
        let viewModel = InfluencerListViewModel(
            client: client(answering: [account("@lea", favorite: true), account("@marie"), account("Hugo", favorite: true)]),
            caching: false
        )

        await viewModel.load()
        #expect(viewModel.people.map(\.handle) == ["@lea", "@marie", "Hugo"])

        await viewModel.show(.loved)
        #expect(viewModel.people.map(\.handle) == ["@lea", "Hugo"])
        #expect(!viewModel.hasMore)
    }

    @Test func anAccountIsFiledUnderItsHandlePastTheAt() {
        #expect(account("@lecturesdelea").indexLetter == "L")
        #expect(account("Élodie lit").indexLetter == "E")
        #expect(account("@_pages").indexLetter == "#")
        #expect(account("@42livres").indexLetter == "#")
        #expect(account("@").indexLetter == "#")
    }

    @Test func aFaceFoundOnAnAccountsPageIsAnnouncedToTheLists() async {
        var awaiting = InfluencerPage.preview
        awaiting.isAwaitingCatalogue = true
        awaiting.avatarURL = nil
        var found = InfluencerPage.preview
        found.avatarURL = URL(string: "https://example.com/lea.jpg")
        var client = InfluencersClient.preview
        client.page = { [awaiting] _ in awaiting }
        client.catalogue = { [found] _ in found }
        let viewModel = InfluencerViewModel(name: "@lecturesdelea", client: client)
        await viewModel.load()

        await confirmation { announced in
            let observer = NotificationCenter.default.addObserver(
                forName: .shioriPortraitFound, object: nil, queue: nil
            ) { _ in announced() }
            await viewModel.buildCatalogueIfAwaiting()
            NotificationCenter.default.removeObserver(observer)
        }
    }
}

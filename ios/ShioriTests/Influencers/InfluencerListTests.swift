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

    private func list(of accounts: [FollowedInfluencer], asked: Calls = Calls()) -> InfluencerListViewModel {
        var client = InfluencersClient.preview
        client.list = { order in
            asked.record(order.rawValue)
            return accounts
        }
        return InfluencerListViewModel(client: client, caching: false)
    }

    @Test func theFavouritesAreTheHeartedAccountsAlone() async {
        let viewModel = list(of: [account("@lea", favorite: true), account("@marie"), account("Hugo", favorite: true)])

        await viewModel.load()
        #expect(viewModel.people.map(\.handle) == ["@lea", "@marie", "Hugo"])

        await viewModel.show(.loved)
        #expect(viewModel.people.map(\.handle) == ["@lea", "Hugo"])
        #expect(!viewModel.hasMore)
    }

    @Test func noHeartGivenLeavesTheFavouritesEmpty() async {
        let viewModel = list(of: [account("@lea"), account("@marie")])

        await viewModel.show(.loved)

        #expect(viewModel.people.isEmpty)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func eachPillAsksForItsOwnOrder() async {
        let asked = Calls()
        let viewModel = list(of: [account("@lea")], asked: asked)

        await viewModel.load()
        await viewModel.show(.name)
        await viewModel.show(.loved)

        #expect(asked.all == [AuthorListOrder.recent, .name, .loved].map(\.rawValue))
    }

    @Test(arguments: [
        ("@lecturesdelea", "L"), ("Élodie lit", "E"), ("@ lea", "L"),
        // Struck through and boxed, as stylised names are.
        ("A\u{0336}lex", "A"), ("@B\u{20E3}ooks", "B"),
        ("@_pages", "#"), ("@42livres", "#"), ("村上春樹", "#"), ("@книга", "#"), ("@", "#"),
    ])
    func anAccountIsFiledUnderItsHandlePastTheAt(handle: String, letter: String) {
        #expect(account(handle).indexLetter == letter)
    }

    @Test func theDiscNeverDrawsASpace() {
        #expect(account("@ lea").initials == "L")
        #expect(account("@").initials == "?")
    }
}

import Foundation
import Testing
@testable import Shiori

/// The AI looks a person up for ten seconds or more while their page is on
/// screen, its heart at hand: the page it answers was read before the tap.
@MainActor
struct PersonHeartDuringLookupTests {
    @Test func aNarratorHeartedDuringTheLookupStaysHearted() async throws {
        var awaiting = NarratorPage.preview
        awaiting.isAwaitingCatalogue = true
        awaiting.favorite = false
        var described = NarratorPage.preview
        described.favorite = false
        let (answer, search) = AsyncStream.makeStream(of: Void.self)
        var client = NarratorsClient.preview
        client.page = { [awaiting] _, _ in awaiting }
        client.catalogue = { [described] _, _ in
            for await _ in answer { break }
            return described
        }
        let viewModel = NarratorViewModel(key: "bernard-gabay", name: "Bernard Gabay", client: client, caching: false)
        await viewModel.load()

        let lookup = Task { await viewModel.buildCatalogueIfAwaiting() }
        await eventually { viewModel.isCataloguing }
        await viewModel.toggleFavorite()
        search.yield()
        await lookup.value

        #expect(viewModel.page?.isAwaitingCatalogue == false)
        #expect(viewModel.isFavorite)
    }

    @Test func anInfluencerWhoseHeartWasTakenBackDuringTheLookupStaysWithout() async throws {
        var awaiting = InfluencerPage.preview
        awaiting.isAwaitingCatalogue = true
        awaiting.favorite = true
        var described = InfluencerPage.preview
        described.favorite = true
        let (answer, search) = AsyncStream.makeStream(of: Void.self)
        var client = InfluencersClient.preview
        client.page = { [awaiting] _ in awaiting }
        client.catalogue = { [described] _ in
            for await _ in answer { break }
            return described
        }
        let viewModel = InfluencerViewModel(name: "@lecturesdelea", client: client)
        await viewModel.load()

        let lookup = Task { await viewModel.buildCatalogueIfAwaiting() }
        await eventually { viewModel.isCataloguing }
        await viewModel.toggleFavorite()
        search.yield()
        await lookup.value

        #expect(viewModel.page?.isAwaitingCatalogue == false)
        #expect(!viewModel.isFavorite)
    }
}

import Foundation
import Testing
@testable import Shiori

/// The first lookup of a person may find their face: the list their page was
/// opened from is told, and only then.
@MainActor
struct PortraitFoundTests {
    nonisolated static let faces: [URL?] = [URL(string: "https://example.com/face.jpg"), nil]

    /// How many times a face was announced on a centre no other test shares.
    private func announcements(during lookup: (NotificationCenter) async -> Void) async -> Int {
        let changes = NotificationCenter()
        let heard = Calls()
        let observer = changes.addObserver(forName: .shioriPortraitFound, object: nil, queue: nil) { _ in
            heard.record("found")
        }
        await lookup(changes)
        changes.removeObserver(observer)
        return heard.all.count
    }

    @Test(arguments: faces)
    func anAuthorsFaceIsAnnouncedOnceFound(face: URL?) async {
        var awaiting = AuthorPage.preview
        awaiting.isAwaitingCatalogue = true
        var described = AuthorPage.preview
        described.author.portraitURL = face
        var client = AuthorsClient.preview
        client.page = { [awaiting] _, _ in awaiting }
        client.catalogue = { [described] _, _ in described }

        let count = await announcements { [client] changes in
            let viewModel = AuthorViewModel(
                key: "robin hobb", name: "Robin Hobb", isOffered: false, client: client, caching: false, changes: changes
            )
            await viewModel.load()
            await viewModel.buildCatalogueIfAwaiting()
        }

        #expect(count == (face == nil ? 0 : 1))
    }

    @Test(arguments: faces)
    func aNarratorsFaceIsAnnouncedOnceFound(face: URL?) async {
        var awaiting = NarratorPage.preview
        awaiting.isAwaitingCatalogue = true
        var described = NarratorPage.preview
        described.portraitURL = face
        var client = NarratorsClient.preview
        client.page = { [awaiting] _, _ in awaiting }
        client.catalogue = { [described] _, _ in described }

        let count = await announcements { [client] changes in
            let viewModel = NarratorViewModel(
                key: "bernard-gabay", name: "Bernard Gabay", client: client, caching: false, changes: changes
            )
            await viewModel.load()
            await viewModel.buildCatalogueIfAwaiting()
        }

        #expect(count == (face == nil ? 0 : 1))
    }

    @Test(arguments: faces)
    func anInfluencersFaceIsAnnouncedOnceFound(face: URL?) async {
        var awaiting = InfluencerPage.preview
        awaiting.isAwaitingCatalogue = true
        var described = InfluencerPage.preview
        described.avatarURL = face
        var client = InfluencersClient.preview
        client.page = { [awaiting] _ in awaiting }
        client.catalogue = { [described] _ in described }

        let count = await announcements { [client] changes in
            let viewModel = InfluencerViewModel(name: "@lecturesdelea", client: client, changes: changes)
            await viewModel.load()
            await viewModel.buildCatalogueIfAwaiting()
        }

        #expect(count == (face == nil ? 0 : 1))
    }
}

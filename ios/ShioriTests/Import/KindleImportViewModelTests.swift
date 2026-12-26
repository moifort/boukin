import Foundation
import Testing
@testable import Shiori

private let account = KindleAccount(
    marketplace: .fr, connectedAt: .now, lastImportedAt: nil, autoSync: true, lastSyncFailedAt: nil
)

private func book(_ asin: String, held: Bool = false) -> ImportableKindleBook {
    ImportableKindleBook(
        asin: asin, title: "Livre \(asin)", authors: ["Auteur"], coverURL: nil, seriesName: nil, volume: nil,
        status: .toRead, alreadyInLibrary: held
    )
}

/// Connected, with one title held and two to import; a sync brings a third.
private func connected(asked: Calls? = nil) -> KindleClient {
    KindleClient(
        connection: { (account, [book("A"), book("B", held: true), book("C")]) },
        startSignIn: { _ in throw Boom() },
        completeSignIn: { _ in account },
        importBooks: { asins, hidden in
            asked?.record(asins.sorted().joined(separator: ","))
            if !hidden.isEmpty { asked?.record("hidden " + hidden.sorted().joined(separator: ",")) }
            return asins.map { Book(id: $0, title: $0, authors: [], status: .toRead) }
        },
        setAutoSync: { _ in throw Boom() },
        syncNow: { (SyncOutcome(imported: 1, updated: 0), account, [book("A"), book("C"), book("D")]) },
        disconnect: {}
    )
}

@MainActor
struct KindleImportViewModelTests {
    @Test func importHidesOnlyWhatIsTickedAndLocked() async {
        let asked = Calls()
        let viewModel = KindleImportViewModel(client: connected(asked: asked))
        await viewModel.load()
        viewModel.toggleHidden(book("A"))
        viewModel.toggleHidden(book("C"))
        viewModel.toggle(book("C"))

        _ = await viewModel.importSelected()

        #expect(asked.all == ["A", "hidden A"])
    }

    // A title ticked after the menu locked the list must not slip through shared.
    @Test func sharingNothingHoldsForATitleTickedAfterwards() async {
        let viewModel = KindleImportViewModel(client: connected())
        await viewModel.load()
        viewModel.deselectAll()

        viewModel.shareNothing(true)
        viewModel.toggle(book("C"))

        #expect(viewModel.sharesNothing)
        #expect(viewModel.isHidden(book("C")))
        viewModel.toggleHidden(book("C"))
        #expect(!viewModel.sharesNothing)
    }

    // A title the sync brings is ticked for the reader: it must not go out
    // shared when they had locked the whole list.
    @Test func aSyncKeepsSharingNothing() async {
        let viewModel = KindleImportViewModel(client: connected())
        await viewModel.load()
        viewModel.shareNothing(true)

        await viewModel.syncNow()

        #expect(viewModel.isSelected(book("D")))
        #expect(viewModel.isHidden(book("D")))
        #expect(viewModel.sharesNothing)
    }

    @Test func aSyncLocksNothingOnItsOwn() async {
        let viewModel = KindleImportViewModel(client: connected())
        await viewModel.load()
        viewModel.toggleHidden(book("A"))

        await viewModel.syncNow()

        #expect(viewModel.isHidden(book("A")))
        #expect(!viewModel.isHidden(book("D")))
    }

    @Test func disconnectForgetsTheLocks() async {
        let viewModel = KindleImportViewModel(client: connected())
        await viewModel.load()
        viewModel.shareNothing(true)

        await viewModel.disconnect()

        #expect(viewModel.hidden.isEmpty)
        #expect(!viewModel.sharesNothing)
    }
}

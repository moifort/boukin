import Foundation
import Testing
@testable import Shiori

@MainActor
struct BlockedReadersViewModelTests {
    @Test func unblockingTakesTheReaderOffTheList() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.unblock = { calls.record($0) }
        let viewModel = BlockedReadersViewModel(client: client)
        await viewModel.load()

        await viewModel.unblock("alix")

        #expect(calls.all == ["alix"])
        #expect(viewModel.readers.map(\.id) == ["paul"])
    }

    @Test func anUnblockingTurnedDownPutsTheReaderBackInTheirPlace() async {
        var client = SettingsClient.preview
        client.unblock = { _ in throw Boom() }
        let viewModel = BlockedReadersViewModel(client: client)
        await viewModel.load()

        await viewModel.unblock("alix")

        #expect(viewModel.readers == BlockedReader.previews)
        #expect(viewModel.refusals["alix"] == 1)
    }

    /// The list was read on the server before the unblocking reached it.
    @Test func aListAskedBeforeDoesNotBringTheReaderBack() async {
        let viewModel = BlockedReadersViewModel(client: .preview)
        await viewModel.load()

        await viewModel.unblock("alix")
        await viewModel.load()

        #expect(viewModel.readers.map(\.id) == ["paul"])
    }
}

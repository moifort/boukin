import Foundation
import Testing
@testable import Boukin

@MainActor
struct FriendBookKnownStoryTests {
    /// Taken back while the server still records it: forgotten once it has.
    @Test func aStoryToldKnownAndTakenBackAtOnceIsForgotten() async {
        let (answer, server) = AsyncStream.makeStream(of: Void.self)
        let calls = Calls()
        var client = FriendsClient.preview
        client.tellKnown = { _, _ in
            for await _ in answer {}
            calls.record("known")
            return "key"
        }
        client.forgetKnown = { calls.record("forget \($0)") }
        let viewModel = FriendBookViewModel(friendId: "friend", bookId: "book", client: client, caching: false)
        await viewModel.load()

        let told = Task { await viewModel.know(KnownAs(how: .read)) }
        while viewModel.known == nil { await Task.yield() }
        let takenBack = Task { await viewModel.know(nil) }
        while viewModel.known != nil { await Task.yield() }
        server.finish()
        await told.value
        await takenBack.value

        #expect(viewModel.known == nil)
        #expect(calls.all == ["known", "forget key"])
    }

    @Test func aStoryTheServerRefusedIsNoLongerShownKnown() async {
        var client = FriendsClient.preview
        client.tellKnown = { _, _ in throw Boom() }
        let viewModel = FriendBookViewModel(friendId: "friend", bookId: "book", client: client, caching: false)
        await viewModel.load()

        await viewModel.know(KnownAs(how: .read))

        #expect(viewModel.known == nil)
        #expect(viewModel.addFailed != nil)
    }
}

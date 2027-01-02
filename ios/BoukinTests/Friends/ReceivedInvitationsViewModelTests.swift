import Foundation
import Testing
@testable import Boukin

@MainActor
struct ReceivedInvitationsViewModelTests {
    private let alix = ReceivedInvitation.previews[0]
    private let paul = ReceivedInvitation.previews[1]

    private func loaded(_ client: FriendsClient) async -> ReceivedInvitationsViewModel {
        let viewModel = ReceivedInvitationsViewModel(client: client)
        await viewModel.load()
        return viewModel
    }

    @Test func loadShowsWhatWaits() async {
        let viewModel = await loaded(.preview)

        #expect(viewModel.waiting == ReceivedInvitation.previews)
    }

    @Test func aFailedRefreshKeepsTheCards() async {
        let fails = Flag()
        var client = FriendsClient.preview
        client.receivedInvitations = {
            if fails.isOn { throw Boom() }
            return ReceivedInvitation.previews
        }
        let viewModel = await loaded(client)
        fails.isOn = true

        await viewModel.load()

        #expect(viewModel.waiting.count == ReceivedInvitation.previews.count)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func acceptingAnswersTheFriendAndTakesTheCardAway() async {
        let calls = Calls()
        var client = FriendsClient.preview
        client.accept = { code in
            calls.record(code)
            return Friend.previews[1]
        }
        let viewModel = await loaded(client)

        let friend = await viewModel.accept(alix)

        #expect(friend?.userId == Friend.previews[1].userId)
        #expect(calls.all == [alix.code])
        #expect(!viewModel.waiting.contains(alix))
    }

    @Test func anInvitationThatLapsedSaysSoAndAsksTheListAgain() async {
        let lapsed = Flag()
        var client = FriendsClient.preview
        client.receivedInvitations = { lapsed.isOn ? [] : ReceivedInvitation.previews }
        client.accept = { _ in
            lapsed.isOn = true
            throw Boom()
        }
        let viewModel = await loaded(client)

        let friend = await viewModel.accept(alix)

        #expect(friend == nil)
        #expect(viewModel.errorMessage != nil)
        #expect(viewModel.waiting.isEmpty)
    }

    @Test func refusingAndBlockingNameTheSender() async {
        let calls = Calls()
        var client = FriendsClient.preview
        client.refuseInvitation = { calls.record("refuse \($0)") }
        client.block = { calls.record("block \($0)") }
        let viewModel = await loaded(client)

        await viewModel.refuse(alix)
        await viewModel.block(paul)

        #expect(calls.all == ["refuse alix", "block paul"])
        #expect(viewModel.waiting == [ReceivedInvitation.previews[2]])
    }

    @Test func anAnswerTheServerTurnedDownBringsTheCardBackInItsPlace() async {
        var client = FriendsClient.preview
        client.block = { _ in throw Boom() }
        let viewModel = await loaded(client)

        await viewModel.block(paul)

        #expect(viewModel.waiting == ReceivedInvitation.previews)
        #expect(viewModel.refusals[paul.id] == 1)
        #expect(viewModel.errorMessage != nil)
    }

    /// The list was read on the server before the refusal reached it.
    @Test func aListAskedBeforeTheAnswerDoesNotBringTheCardBack() async {
        let viewModel = await loaded(.preview)

        await viewModel.refuse(alix)
        await viewModel.load()

        #expect(!viewModel.waiting.contains(alix))
    }

    /// Two lists asked for, the first answering last: what it holds is older.
    @Test func aListOvertakenByALaterOneIsDropped() async {
        let calls = Calls()
        let released = Flag()
        var client = FriendsClient.preview
        client.receivedInvitations = {
            calls.record("load")
            guard calls.all.count == 1 else { return [] }
            while !released.isOn { try await Task.sleep(for: .milliseconds(5)) }
            return ReceivedInvitation.previews
        }
        let viewModel = ReceivedInvitationsViewModel(client: client)
        let first = Task { await viewModel.load() }
        await eventually { calls.all.count == 1 }

        await viewModel.load()
        released.isOn = true
        await first.value

        #expect(viewModel.waiting.isEmpty)
    }

    @Test func nothingElseIsAnsweredWhileAnAcceptanceIsOnItsWay() async {
        let calls = Calls()
        let released = Flag()
        var client = FriendsClient.preview
        client.accept = { code in
            calls.record("accept \(code)")
            while !released.isOn { try await Task.sleep(for: .milliseconds(5)) }
            return Friend.previews[1]
        }
        client.refuseInvitation = { calls.record("refuse \($0)") }
        client.block = { calls.record("block \($0)") }
        let viewModel = await loaded(client)
        let first = Task { await viewModel.accept(alix) }
        await eventually { calls.all.count == 1 }

        await viewModel.refuse(alix)
        await viewModel.block(alix)
        let second = await viewModel.accept(alix)
        released.isOn = true
        let friend = await first.value

        #expect(second == nil)
        #expect(friend != nil)
        #expect(calls.all == ["accept \(alix.code)"])
    }
}

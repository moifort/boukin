import Foundation
import Testing

@testable import Shiori

/// The hero's page on shared captures: where it stands, launch after launch.
@MainActor
struct CaptureInviteTests {
    private func store() -> CaptureInvite {
        let suite = "capture-invite-\(UUID().uuidString)"
        return CaptureInvite(defaults: { UserDefaults(suiteName: suite)! })
    }

    private func client(asking prompts: [HomePrompt], dashboard: Dashboard = .preview) -> HomeClient {
        var client = HomeClient.preview
        client.opening = { HomeOpening(dashboard: dashboard, discoveries: .preview, prompts: prompts) }
        return client
    }

    /// The home, opened and loaded, as one launch does; `drawn`, its carousel
    /// on screen.
    private func launch(_ client: HomeClient, _ invite: CaptureInvite, drawn: Bool = true) async -> HomeViewModel {
        let viewModel = HomeViewModel(client: client, caching: false, captureInvite: invite)
        await viewModel.load()
        if drawn, viewModel.shownCaptureInvite != nil { viewModel.countCaptureOpening() }
        return viewModel
    }

    @Test func leadsThreeOpeningsThenJoinsTheLastPages() async {
        let invite = store()
        let client = client(asking: [.screenshot, .kindle])
        for _ in 1...CaptureInvite.leadingOpenings {
            let viewModel = await launch(client, invite)
            #expect(viewModel.shownCaptureInvite == .first)
            // Loaded again, the same opening counts once.
            await viewModel.load()
            viewModel.countCaptureOpening()
            #expect(viewModel.shownCaptureInvite == .first)
        }
        let viewModel = await launch(client, invite)
        #expect(viewModel.shownCaptureInvite == .last)
        #expect(viewModel.shownPrompt == .kindle)
    }

    @Test func anEmptyShelfShowsNothingAndCountsNoOpening() async {
        let invite = store()
        let viewModel = await launch(client(asking: [.screenshot], dashboard: .empty), invite)
        #expect(viewModel.shownCaptureInvite == nil)
        #expect(invite.place == .first)
        for _ in 1..<CaptureInvite.leadingOpenings { invite.countOpening() }
        #expect(invite.place == .first)
    }

    /// An unfolded screen has no carousel: the page was not seen.
    @Test func anOpeningThatDrawsNoCarouselIsNotCounted() async {
        let invite = store()
        for _ in 0...CaptureInvite.leadingOpenings {
            _ = await launch(client(asking: [.screenshot]), invite, drawn: false)
        }
        #expect(invite.place == .first)
    }

    @Test func turnedDownItStaysUntilThePageIsLeftAndTheNextLaunchKnows() async {
        let invite = store()
        let viewModel = await launch(client(asking: [.screenshot]), invite)
        #expect(invite.isAsked)

        #expect(await viewModel.dismiss(.screenshot, dismissed: true))
        #expect(viewModel.shownCaptureInvite == .first)
        #expect(!invite.isAsked)

        await viewModel.releaseTaken()
        #expect(viewModel.shownCaptureInvite == nil)
    }

    @Test func refusedByTheServerItIsAskedAgain() async {
        let invite = store()
        var refusing = client(asking: [.screenshot])
        refusing.dismissPrompt = { _, _ in throw Boom() }
        let viewModel = await launch(refusing, invite)

        #expect(await !viewModel.dismiss(.screenshot, dismissed: true))
        #expect(viewModel.shownCaptureInvite == .first)
        #expect(invite.isAsked)
    }

    @Test func oneShareMadeTheNextAnswerTakesItAway() async {
        let invite = store()
        _ = await launch(client(asking: [.screenshot]), invite)
        let viewModel = await launch(client(asking: []), invite)
        #expect(viewModel.shownCaptureInvite == nil)
        #expect(!invite.isAsked)
    }
}

/// The film of a capture shared, and the sentence it lights.
@MainActor
struct CaptureDemoPlaybackTests {
    @Test func eachPartOfTheSentenceLightsOnceInOrder() {
        let parts = CaptureDemoStep.allCases.compactMap(\.spokenPart)
        #expect(parts == parts.sorted())
        #expect(Set(parts) == [0, 1, 2])
        #expect(CaptureDemoStep.allCases.map(\.lasts).reduce(.zero, +) == .milliseconds(7600))
    }

    @Test func playsThreeTimesThenRestsAndOnceMoreWhenAsked() async {
        let waits = Waits()
        let playback = CaptureDemoPlayback(wait: { _ in await waits.add() })
        let steps = CaptureDemoStep.allCases.count

        await playback.play(isInSight: true)
        #expect(await waits.count == 3 * steps)
        #expect(playback.step == .rest)

        await playback.play(isInSight: true)
        #expect(await waits.count == 3 * steps)

        playback.replay()
        await playback.play(isInSight: true)
        #expect(await waits.count == 4 * steps)
    }

    @Test func leftMidwayItGoesBackToTheBookAndPlaysWhatIsLeft() async {
        let waits = Waits()
        // Cancelled on the second step of the first loop.
        let playback = CaptureDemoPlayback(wait: { _ in
            await waits.add()
            if await waits.count == 2 { throw CancellationError() }
        })
        await playback.play(isInSight: true)
        #expect(playback.step == .watching)

        await playback.play(isInSight: false)
        #expect(playback.step == .rest)

        await playback.play(isInSight: true)
        #expect(await waits.count == 2 + 1 + 3 * CaptureDemoStep.allCases.count)
    }

    private actor Waits {
        private(set) var count = 0
        func add() { count += 1 }
    }
}

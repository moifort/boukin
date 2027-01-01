import Foundation
import SwiftUI
import Testing
@testable import Shiori

@MainActor
struct DiscoveryTipsTests {
    private let defaults: UserDefaults

    init() throws {
        defaults = try #require(UserDefaults(suiteName: "discovery-tips-\(UUID().uuidString)"))
    }

    @Test func aBubbleComesBackUntilUnderstood() {
        let tips = DiscoveryTips(defaults: defaults)
        #expect(DiscoveryTip.allCases.allSatisfy(tips.isWanted))

        tips.understand(.author)

        #expect(!tips.isWanted(.author))
        #expect(tips.isWanted(.narrator))
        // The next launch reads it back.
        #expect(!DiscoveryTips(defaults: defaults).isWanted(.author))
    }

    @Test func theTwoAudioBubblesAreUnderstoodTogether() {
        let tips = DiscoveryTips(defaults: defaults)
        tips.understand(.awaitAudioToAdd)

        #expect(!tips.isWanted(.awaitAudio))
        #expect(tips.isWanted(.awaitTranslation))
    }

    // One is in a menu, the other a lock: two gestures to learn.
    @Test func theTwoWaysNotToShareAreUnderstoodApart() {
        let tips = DiscoveryTips(defaults: defaults)
        tips.understand(.hideScanned)

        #expect(!tips.isWanted(.hideScanned))
        #expect(tips.isWanted(.hideImported))
    }

    @Test func aPageBesideAnotherWaitsForTheScreen() {
        let tips = DiscoveryTips(defaults: nil), page = UUID(), other = UUID()

        #expect(tips.take(for: page))
        #expect(!tips.take(for: other))
        tips.release(other)
        #expect(tips.holder == page)
        tips.release(page)
        #expect(tips.take(for: other))
    }

    @Test func whatStoppedBeingTrueIsWithdrawnWhereItsButtonIs() {
        let anchor = DiscoveryTipAnchor(), frame = CGRect(x: 1, y: 2, width: 3, height: 4)
        anchor.place(.series, at: frame)
        #expect(anchor.present == [.series])

        anchor.withdraw(.series)

        #expect(anchor.present.isEmpty)
        #expect(anchor.withdrawn == .series)
        // Kept: the bubble goes back into it.
        #expect(anchor.frames[.series] == frame)
    }

    /// As on a reader's phone, where nothing gives the bar's buttons an
    /// accessibility identifier.
    @Test func aBarButtonIsFoundByItsTitleAlone() async throws {
        let probe = TipProbe()
        let page = NavigationStack {
            TipProbeView(probe: probe).toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button(String("Suivre"), systemImage: "heart") {}.labelStyle(.iconOnly)
                }
            }
        }
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = UIHostingController(rootView: page)
        window.isHidden = false
        defer { window.isHidden = true }

        var found: TipProbe.BarButton?
        for _ in 0..<40 where found == nil {
            try await Task.sleep(for: .milliseconds(50))
            found = probe.barButton(titled: ["Ne plus suivre", "Suivre"])
        }

        let button = try #require(found)
        #expect(button.frame.midX > window.bounds.midX)
        #expect(button.view != nil)
        #expect(probe.barButton(titled: ["Autre"]) == nil)
    }

    @Test func turnedOffItWantsNothing() {
        #expect(!DiscoveryTips(defaults: defaults, isOn: false).isWanted(.series))
    }

    /// A reader's own bubbles, on a day after their first one: a launch each time.
    private func tips(onDay day: Int) -> DiscoveryTips {
        // Noon: never near midnight, whatever the time zone.
        let first = Calendar.current.date(from: DateComponents(year: 2027, month: 1, day: 4, hour: 12))!
        let now = Calendar.current.date(byAdding: .day, value: day, to: first)!
        return DiscoveryTips(defaults: defaults, isPaced: true, now: { now })
    }

    @Test func noneComesOnTheFirstDayButTheLockOfAnImport() {
        #expect(DiscoveryTip.allCases.filter(tips(onDay: 0).isWanted) == [.hideImported])
        #expect(DiscoveryTip.allCases.allSatisfy(tips(onDay: 1).isWanted))
    }

    @Test func oneADayInTheWholeApp() {
        _ = tips(onDay: 0)
        let day = tips(onDay: 1)
        day.noteShown(.author)

        #expect(DiscoveryTip.allCases.filter(day.isWanted) == [.hideImported])
        // Relaunched the same day, and the next one.
        #expect(DiscoveryTip.allCases.filter(tips(onDay: 1).isWanted) == [.hideImported])
        #expect(tips(onDay: 2).isWanted(.narrator))
    }

    @Test func theLockOfAnImportTakesTheDayOfTheOthers() {
        _ = tips(onDay: 0)
        tips(onDay: 1).noteShown(.hideImported)

        #expect(DiscoveryTip.allCases.allSatisfy { !tips(onDay: 1).isWanted($0) })
    }

    @Test func oneNotAnsweredComesBackAWeekLaterThreeTimesInAll() {
        _ = tips(onDay: 0)
        tips(onDay: 1).noteShown(.awaitAudio)
        #expect(!tips(onDay: 7).isWanted(.awaitAudio))
        // The two audio bubbles say one thing.
        #expect(!tips(onDay: 7).isWanted(.awaitAudioToAdd))
        #expect(tips(onDay: 7).isWanted(.awaitTranslation))

        #expect(tips(onDay: 8).isWanted(.awaitAudio))
        tips(onDay: 8).noteShown(.awaitAudioToAdd)
        tips(onDay: 15).noteShown(.awaitAudio)
        #expect(!tips(onDay: 60).isWanted(.awaitAudio))
    }

    @Test func aBubbleOnScreenIsNotTakenForUnderstood() {
        _ = tips(onDay: 0)
        let day = tips(onDay: 1)
        day.noteShown(.series)

        #expect(!day.isWanted(.series))
        #expect(!day.isUnderstood(.series))
    }

    @Test func whatTheReaderUsesIsNeverShown() {
        tips(onDay: 0).learn(fromUseOf: .author)

        #expect(!tips(onDay: 1).isWanted(.author))
        #expect(tips(onDay: 1).isWanted(.narrator))

        // The captures show theirs whatever the showcase follows.
        let captured = DiscoveryTips(defaults: nil)
        captured.learn(fromUseOf: .author)
        #expect(captured.isWanted(.author))
    }

    @Test func anEditionAwaitedShowsTheReaderKnowsHow() {
        let offer = EditionOffer(formats: [.book, .audiobook], awaited: [.pending(format: .audiobook, of: .preview)])
        #expect(offer.awaits(.awaitAudio))
        #expect(!offer.awaits(.awaitTranslation))
    }

    @Test func anAuthorHeldThroughASagaAloneIsWorthFollowing() throws {
        // Every book of theirs in the showcase is a volume of one saga.
        let page = try #require(Showcase.authorPage(key: "matt dinniman"))
        #expect(page.books.isEmpty)
        #expect(page.keepsABook)
    }

    @Test func anEditionOutIsNoLongerSaidToBeWaitedFor() {
        var out = AwaitedEdition.pending(format: .audiobook, of: .preview)
        #expect(EditionOffer(formats: [.book, .audiobook], awaited: [out]).tips == [.awaitTranslation, .awaitAudio])

        out.release.state = .available
        #expect(EditionOffer(formats: [.book, .audiobook], awaited: [out]).tips == [.awaitTranslation])
    }
}

struct DiscoveryTipPlacementTests {
    private let screen = CGSize(width: 393, height: 852)
    private let insets = EdgeInsets(top: 103, leading: 0, bottom: 83, trailing: 0)

    private func place(_ target: CGRect, isInBar: Bool = false) -> DiscoveryTipPlacement {
        DiscoveryTipPlacement(target: target, height: 150, container: screen, insets: insets, isInBar: isInBar)
    }

    @Test func aBarButtonHasItsBubbleUnderItInsideTheScreen() {
        let place = place(CGRect(x: 330, y: 59, width: 44, height: 44), isInBar: true)

        #expect(place.origin == CGPoint(x: 393 - 312 - 8, y: 107))
        #expect(!place.isAbove)
        #expect(place.isTargetVisible)
        // The arrow under the button, short of the rounded corner.
        #expect(place.origin.x + place.arrowX <= 393 - 8 - DiscoveryTipShape.radius)
    }

    @Test func aButtonLowOnTheScreenHasItsBubbleAbove() {
        let place = place(CGRect(x: 20, y: 700, width: 120, height: 50))

        #expect(place.isAbove)
        #expect(place.origin == CGPoint(x: 8, y: 546))
    }

    @Test func aButtonScrolledUnderTheBarTakesItsBubbleAway() {
        #expect(!place(CGRect(x: 20, y: 40, width: 120, height: 50)).isTargetVisible)
        #expect(!place(CGRect(x: 20, y: 760, width: 120, height: 50)).isTargetVisible)
        #expect(place(CGRect(x: 20, y: 140, width: 120, height: 50)).isTargetVisible)
    }

    @Test func aButtonUnderAClearBarIsInSightUntilItLeavesIt() {
        func place(_ y: CGFloat) -> DiscoveryTipPlacement {
            DiscoveryTipPlacement(
                target: CGRect(x: 24, y: y, width: 345, height: 44), height: 150,
                container: screen, insets: insets, isInBar: false, clearBar: 50
            )
        }
        #expect(place(60).isTargetVisible)
        #expect(!place(60).isAbove)
        #expect(!place(20).isTargetVisible)
    }

    @Test func aBubbleThatFitsOnNeitherSideKeepsItsButtonsInReach() {
        let place = DiscoveryTipPlacement(
            target: CGRect(x: 20, y: 300, width: 120, height: 50), height: 420,
            container: screen, insets: insets, isInBar: false
        )
        #expect(place.isAdrift)
        #expect(place.origin.y + 420 <= 852 - 83 - 8)
        #expect(place.origin.y >= 103)
    }

    @Test func aNarrowWindowNarrowsTheBubble() {
        let place = DiscoveryTipPlacement(
            target: CGRect(x: 240, y: 59, width: 44, height: 44), height: 150,
            container: CGSize(width: 300, height: 600), insets: insets, isInBar: true
        )
        #expect(place.width == 284)
        #expect(place.origin.x == 8)
    }
}

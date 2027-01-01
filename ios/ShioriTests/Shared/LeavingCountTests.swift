import Foundation
import Testing
import UIKit
@testable import Shiori

/// When a choice that takes its card away stops being open to a second tap.
@MainActor
struct LeavingCountTests {
    private let count = LeavingCount()

    @Test func theNextActionSettlesItOnce() {
        count.start()
        #expect(count.settle())
        // The time that runs out behind it finds nothing left to settle.
        #expect(!count.settle())
    }

    @Test func nothingIsSettledBeforeTheCountStarts() {
        #expect(!count.settle())
    }

    @Test func aChoiceTakenBackIsNeverSettled() {
        count.start()
        count.takeBack()
        #expect(!count.settle())
    }

    @Test func whatIsSettledLeavesOnce() {
        count.start()
        #expect(!count.depart())
        #expect(count.settle())
        #expect(count.depart())
        #expect(!count.depart())
    }

    /// The row still moving, the reader takes the choice back.
    @Test func aChoiceTakenBackBeforeItLeavesStays() {
        count.start()
        #expect(count.settle())
        count.takeBack()
        #expect(!count.depart())
    }

    @Test func aCardSwipedBackToCountsAgain() {
        count.start()
        #expect(count.settle())
        count.start()
        #expect(count.isOpen)
        #expect(!count.depart())
        #expect(count.settle())
    }

    @Test func aChoiceMadeAgainIsSettledByTheNextTap() {
        count.start()
        count.takeBack()
        count.start()
        #expect(count.settle())
    }

    /// The window is listened to only while a choice counts down.
    @Test func theWindowIsLeftAloneOnceNothingCounts() {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
        let before = window.gestureRecognizers?.count ?? 0
        let place = TouchesElsewhere.Place(frame: CGRect(x: 100, y: 100, width: 90, height: 28))
        window.addSubview(place)
        #expect(window.gestureRecognizers?.count ?? 0 == before)
        place.isOn = true
        #expect(window.gestureRecognizers?.count == before + 1)
        place.isOn = false
        #expect(window.gestureRecognizers?.count ?? 0 == before)
        place.isOn = true
        place.removeFromSuperview()
        #expect(window.gestureRecognizers?.count ?? 0 == before)
    }

    /// The eye widened into « Masqué » answers past its edge, where it was
    /// first pressed.
    @Test func aTapInTheButtonsRoomIsItsOwn() {
        let place = TouchesElsewhere.Place(frame: CGRect(x: 0, y: 0, width: 90, height: 28))
        #expect(place.isReached(from: CGPoint(x: 94, y: -4)))
        #expect(!place.isReached(from: CGPoint(x: 110, y: 14)))
        place.trailingRoom = 34
        #expect(place.isReached(from: CGPoint(x: 110, y: 14)))
        #expect(!place.isReached(from: CGPoint(x: 140, y: 14)))
    }

    @Test func theCardShownIsShiftedOnlyByOneBeforeIt() {
        #expect(CardRow.isShifted(shown: 2, from: [1, 2, 3], to: [2, 3]))
        #expect(!CardRow.isShifted(shown: 2, from: [1, 2, 3], to: [1, 2]))
        #expect(!CardRow.isShifted(shown: 1, from: [1, 2, 3], to: [2, 3]))
        #expect(!CardRow.isShifted(shown: nil, from: [1, 2], to: [2]))
    }

    /// A row scrolled sideways inside a page that scrolls down, as Découvrir's.
    @Test func onlyARowScrolledSidewaysTakesItsCardAway() {
        let page = UIScrollView(frame: CGRect(x: 0, y: 0, width: 400, height: 800))
        let row = UIScrollView(frame: CGRect(x: 0, y: 100, width: 400, height: 150))
        let place = TouchesElsewhere.Place(frame: CGRect(x: 150, y: 110, width: 90, height: 28))
        page.addSubview(row)
        row.addSubview(place)
        #expect(!place.isAwaySideways)

        page.contentOffset.y = 400
        #expect(!place.isAwaySideways)

        page.contentOffset.y = 0
        row.contentOffset.x = 350
        #expect(place.isAwaySideways)
    }
}

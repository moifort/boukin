import SwiftUI
import Testing
@testable import Shiori

@MainActor
struct BookPageDeskTests {
    private func page(_ id: String, offset: CGFloat = 0, title: String = "Dune") -> PutAwayPage {
        PutAwayPage(
            id: id,
            cover: Book(id: "dune", title: title, authors: ["Frank Herbert"], status: .toRead),
            scroll: PageScroll(offset: offset),
            page: AnyView(EmptyView())
        )
    }

    @Test func aPagePutAwayIsTakenUpAgainWhereItWasLeft() {
        let desk = BookPageDesk()
        #expect(!desk.putAway(page("dune", offset: 240)))
        #expect(desk.open == nil)

        desk.resume("dune")
        #expect(desk.open?.id == "dune")
        #expect(desk.open?.scroll.target == 240)
        #expect(desk.paused.isEmpty)
    }

    @Test func theLatestIsInFrontAndTheOldestLeavesForAFourth() {
        let desk = BookPageDesk()
        for id in ["a", "b", "c", "d"] { desk.putAway(page(id)) }
        #expect(desk.paused.map(\.id) == ["d", "c", "b"])
    }

    @Test func aPagePutAwayTwiceComesToTheFrontOnce() {
        let desk = BookPageDesk()
        for id in ["a", "b", "a"] { desk.putAway(page(id)) }
        #expect(desk.paused.map(\.id) == ["a", "b"])
    }

    @Test func putAwayFromInsideAPageTakenUpBothFloat() {
        let desk = BookPageDesk()
        desk.putAway(page("saga"))
        desk.resume("saga")
        #expect(desk.putAway(page("volume")))
        #expect(desk.open == nil)
        #expect(desk.paused.map(\.id) == ["volume", "saga"])
    }

    @Test func pulledDownThePageFloatsClosedItIsGone() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.resume("a")
        desk.putAwayOpen()
        #expect(desk.paused.map(\.id) == ["a"])

        desk.resume("a")
        desk.close("a")
        #expect(desk.open == nil)
        #expect(desk.paused.isEmpty)
    }

    @Test func nothingIsTakenUpOverAPageOpen() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.putAway(page("b"))
        desk.resume("a")
        desk.resume("b")
        #expect(desk.open?.id == "a")
        #expect(desk.paused.map(\.id) == ["b"])
    }

    @Test func oneSwipedAwayLeavesTheOthers() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.putAway(page("b"))
        desk.dismiss("b")
        #expect(desk.paused.map(\.id) == ["a"])
    }

    @Test func thePageTakenUpPutAwayFromItsBarFloatsOnce() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.resume("a")
        #expect(desk.putAway(page("a")))
        #expect(desk.paused.map(\.id) == ["a"])
    }

    @Test func putAwayFromInsideTheOldestLeavesForBoth() {
        let desk = BookPageDesk()
        for id in ["a", "b", "c"] { desk.putAway(page(id)) }
        desk.resume("c")
        desk.putAway(page("d"))
        #expect(desk.paused.map(\.id) == ["d", "c", "b"])
    }

    @Test func aCoverPickedOnThePageTakenUpFloatsWithIt() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.update(page("a", title: "Unseen"))
        #expect(desk.paused.map(\.cover.title) == ["Dune"])
        desk.resume("a")
        desk.update(page("b", title: "Another"))
        desk.update(page("a", title: "Picked"))
        desk.putAwayOpen()
        #expect(desk.paused.map(\.cover.title) == ["Picked"])
    }

    @Test func closingAnotherPageLeavesTheOneOpen() {
        let desk = BookPageDesk()
        desk.putAway(page("a"))
        desk.resume("a")
        desk.close("b")
        #expect(desk.open?.id == "a")
        #expect(desk.holds("a"))
        #expect(!desk.holds("b"))
    }

    @Test func aPageLeftAtItsTopHasNowhereToGoBackTo() {
        let scroll = PageScroll()
        scroll.restore()
        #expect(scroll.target == nil)
    }
}

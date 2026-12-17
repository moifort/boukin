import Foundation
import Testing
@testable import Shiori

struct WidgetShelfTests {
    @Test func newYearDropsLastYearsNumbersAndPastReleases() throws {
        let calendar = Calendar(identifier: .gregorian)
        let today = try #require(calendar.date(from: DateComponents(year: 2027, month: 1, day: 1, hour: 12)))
        let yesterday = try #require(calendar.date(byAdding: .day, value: -1, to: today))
        let old = WidgetBook(id: "old", title: "Old", date: yesterday)
        let current = WidgetBook(id: "today", title: "Today", date: calendar.startOfDay(for: today))
        let shelf = WidgetShelf(releases: [old, current], discoveries: [old], discoveryMonth: "2026-11",
                                year: 2026, read: 8, pages: 1200, hours: 10, months: [8], finished: [old])
        let updated = shelf.current(at: today, offset: 0)
        #expect(updated.releases == [current])
        #expect(updated.discoveries.isEmpty)
        #expect(updated.year == 2027)
        #expect(updated.hours == 0 && updated.pages == 0 && updated.read == 0)
        #expect(updated.finished.isEmpty && updated.months.isEmpty)
    }

    @Test func currentReadingFollowsActivityAcrossFormats() {
        let page = WidgetBook(id: "book", title: "Dune", page: 112)
        let recording = WidgetBook(id: "audio", title: "Endymion", asin: "asin")
        let now = Date.now
        var shelf = WidgetShelf(reading: [page], dashboardAt: now)
        var player = WidgetAudio(book: recording, elapsed: 12, duration: 60)

        // Opening the app restores a paused player, without a new listening.
        #expect(shelf.merging(player) == shelf)
        player.listenedAt = now.addingTimeInterval(-1)
        #expect(shelf.merging(player) == shelf)

        player.listenedAt = now.addingTimeInterval(1)
        #expect(shelf.merging(player).audio == player)
        #expect(shelf.merging(player).reading.isEmpty)

        // A later page takes the same widget back, even after an artwork update.
        shelf.dashboardAt = now.addingTimeInterval(2)
        player.updated = now.addingTimeInterval(3)
        #expect(shelf.merging(player) == shelf)
        #expect(WidgetShelf(dashboardAt: shelf.dashboardAt).merging(player).audio == nil)
    }

    @Test func matchingPlayerKeepsTheLibraryLinkAndCover() {
        let book = WidgetBook(id: "library", title: "Endymion", cover: Data([1]), asin: "asin")
        let shelf = WidgetShelf(dashboardAt: .now, audio: WidgetAudio(book: book))
        let player = WidgetAudio(book: WidgetBook(id: "asin", title: book.title, asin: book.asin),
                                 elapsed: 42, duration: 3600)
        let current = shelf.merging(player)
        #expect(current.audio?.book == book)
        #expect(current.audio?.elapsed == 42)
    }

    @Test func pileCanShrinkBetweenShuffles() {
        let a = WidgetBook(id: "a", title: "A")
        let b = WidgetBook(id: "b", title: "B")
        #expect(WidgetShelf(pile: [a, b]).current(at: .now, offset: 5).pile == [b, a])
        #expect(WidgetShelf().current(at: .now, offset: 5).pile.isEmpty)
    }

    @Test func pageOverridesEstimateAndStaysWithinBounds() {
        var book = WidgetBook(id: "id", title: "Book", percentage: 18)
        #expect(book.percent == 18)
        book.pages = 664
        book.page = 412
        #expect(book.percent == 62)
        book.page = 700
        #expect(book.percent == 100)
    }

    @Test func linksRoundTripWithoutInterferingWithInvitations() {
        let route = WidgetRoute(.release, "saga / + ?é#&")
        let parsed = WidgetRoute(url: route.url)
        #expect(parsed?.destination == .release)
        #expect(parsed?.item == route.item)
        #expect(WidgetRoute(url: URL(string: "shiori://invite/book")!) == nil)
    }
}

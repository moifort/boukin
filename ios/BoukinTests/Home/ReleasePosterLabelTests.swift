import Foundation
import Testing
@testable import Boukin

/// A cover of "Prochaines sorties": the day in the calendar leaf, and in the
/// foot what the leaf does not say.
struct ReleasePosterLabelTests {
    private func release(date: String?, announcer: String? = "Pika") -> UpcomingRelease {
        UpcomingRelease(
            id: "author~blue-lock", source: .author, format: .audiobook, title: "Blue Lock",
            authors: ["Muneyuki Kaneshiro"], date: date, coverURL: nil, seriesName: nil, volume: nil,
            author: nil, sagaRating: nil, sagaFavorite: false, announcer: announcer
        )
    }

    private func day(_ offset: Int) -> String {
        Calendar.current.date(byAdding: .day, value: offset, to: .now)!
            .formatted(.iso8601.year().month().day())
    }

    @Test func aReleaseToComeNamesWhoAnnouncesIt() {
        let label = HomeRelease.announced(release(date: day(10))).posterLabel

        #expect(label.releaseDate == day(10))
        #expect(label.caption == "Pika")
    }

    @Test func aReleaseToComeFromNobodyKnownSaysNothing() {
        #expect(HomeRelease.announced(release(date: day(10), announcer: nil)).posterLabel.caption.isEmpty)
    }

    @Test func aReleaseOutKeepsItsDayAndIsAvailable() {
        let label = HomeRelease.announced(release(date: day(-3))).posterLabel

        #expect(label.releaseDate == day(-3))
        #expect(label.caption == String(localized: "Disponible"))
    }

    @Test func anUndatedReleaseIsAnnouncedInTheFootWithNoLeaf() {
        let home = HomeRelease.announced(release(date: nil)).posterLabel
        let shelf = FavoriteAuthorReleasesRail.label(of: release(date: nil))

        #expect(home.releaseDate == nil)
        #expect(home.caption == String(localized: "Annoncé"))
        #expect(shelf == home)
    }

    @Test func aDatedReleaseOfTheAuthorsShelfNamesItsAuthor() {
        let label = FavoriteAuthorReleasesRail.label(of: release(date: "2027-03"))

        #expect(label.releaseDate == "2027-03")
        #expect(label.caption == "M. Kaneshiro")
    }
}

import Foundation
import Testing
@testable import Boukin

struct LibraryMosaicFootTests {
    private func book(
        _ status: ReadingStatus,
        rating: Double? = nil,
        favorite: Bool = false,
        seriesRating: Double? = nil,
        seriesFavorite: Bool = false
    ) -> Book {
        var book = Book(id: "b", title: "22/11/63", authors: ["Stephen King"], status: status)
        book.rating = rating
        book.favorite = favorite
        book.seriesRating = seriesRating
        book.seriesFavorite = seriesFavorite
        return book
    }

    @Test func aRecordingUnderWaySaysHowFarThePlayerGot() {
        var heard = book(.reading)
        heard.listeningProgress = 60
        #expect(LibraryMosaicFoot(heard) == .progress("60%"))
    }

    @Test func aBookUnderWaySaysHowFarItsPagesGo() {
        var open = book(.reading)
        open.pageProgress = 34
        #expect(LibraryMosaicFoot(open) == .progress("34%"))
        open.pageCount = 300
        open.currentPage = 150
        #expect(LibraryMosaicFoot(open) == .progress("50%"))
    }

    @Test func aBookReadAgainShowsItsProgressOverItsStars() {
        var again = book(.reading, rating: 4, favorite: true)
        again.listeningProgress = 12
        #expect(LibraryMosaicFoot(again) == .progress("12%"))
    }

    @Test func aBookUnderWayWithNoKnownProgressSaysNothing() {
        #expect(LibraryMosaicFoot(book(.reading)) == nil)
        #expect(LibraryMosaicFoot(book(.reading, rating: 4)) == nil)
    }

    @Test func aBookReadShowsItsHeartOrItsStars() {
        #expect(LibraryMosaicFoot(book(.read, rating: 3, favorite: true)) == .favorite(inherited: false))
        #expect(LibraryMosaicFoot(book(.read, rating: 4)) == .stars(4, inherited: false))
        #expect(LibraryMosaicFoot(book(.read)) == nil)
    }

    @Test func anUnratedVolumeInheritsItsSeriesVerdict() {
        #expect(LibraryMosaicFoot(book(.read, seriesRating: 4)) == .stars(4, inherited: true))
        #expect(LibraryMosaicFoot(book(.read, seriesRating: 5, seriesFavorite: true)) == .favorite(inherited: true))
        #expect(LibraryMosaicFoot(book(.read, seriesRating: 4, seriesFavorite: true)) == .favorite(inherited: true))
        #expect(LibraryMosaicFoot(book(.read, seriesRating: 5, seriesFavorite: false)) == .stars(5, inherited: true))
        // A volume not read yet inherits nothing.
        #expect(LibraryMosaicFoot(book(.toRead, seriesRating: 5, seriesFavorite: true)) == nil)
    }

    @Test func aVolumesOwnRatingOverridesItsSeries() {
        #expect(
            LibraryMosaicFoot(book(.read, rating: 4, favorite: false, seriesRating: 5, seriesFavorite: true))
                == .stars(4, inherited: false)
        )
        #expect(
            LibraryMosaicFoot(book(.read, rating: 4, favorite: true, seriesRating: 3, seriesFavorite: false))
                == .favorite(inherited: false)
        )
    }

    @Test func aBookNotUnderWayKeepsNoProgress() {
        var dropped = book(.dropped)
        dropped.listeningProgress = 40
        #expect(LibraryMosaicFoot(dropped) == nil)
        var done = book(.read, rating: 5)
        done.listeningProgress = 100
        #expect(LibraryMosaicFoot(done) == .stars(5, inherited: false))
    }

    @Test func aPileBookUnderWaySaysItsProgressOverItsOrigin() {
        var open = book(.reading)
        open.origin = BookOrigin(.kindle)
        open.pageProgress = 60
        #expect(PileShelfEntry(book: open, kinds: [.toFinish]).footCaption == "60%")
        open.pageProgress = nil
        #expect(PileShelfEntry(book: open, kinds: [.toFinish]).footCaption == open.origin?.label)
    }
}

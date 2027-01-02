import Foundation
import Testing
@testable import Boukin

/// Which pages of a book not in the library tag its publisher: a release while it is news.
@MainActor
struct PublisherTagTests {
    private func page(
        date: String?, isOut: Bool? = nil, stateTag: String? = nil, publisher: String? = "Bragelonne"
    ) -> UnownedBookPage {
        var book = Book.preview
        book.publisher = publisher
        return UnownedBookPage(
            book: book, releaseDate: date, isDescribing: false, store: nil, isAlerted: false,
            stateTag: stateTag, isOut: isOut
        )
    }

    private func day(_ offset: Int) -> String {
        Calendar.current.date(byAdding: .day, value: offset, to: .now)!
            .formatted(.iso8601.year().month().day())
    }

    @Test func aReleaseToComeNamesItsPublisherDatedOrNot() {
        #expect(page(date: day(20)).publisherTag == "Bragelonne")
        #expect(page(date: nil).publisherTag == "Bragelonne")
    }

    @Test func aPublisherNobodyKnowsDrawsNoTag() {
        #expect(page(date: day(20), publisher: nil).publisherTag == nil)
    }

    @Test func aReleaseJustOutStillNamesItAnOlderOneDoesNot() {
        #expect(page(date: day(-3), isOut: true).publisherTag == "Bragelonne")
        #expect(page(date: day(-800), isOut: true).publisherTag == nil)
        #expect(page(date: nil, isOut: true).publisherTag == nil)
    }

    /// The publisher known then is the original's.
    @Test func anEditionNobodyAnnouncedNamesNobody() {
        #expect(page(date: nil, stateTag: "Pas annoncé").publisherTag == nil)
    }
}

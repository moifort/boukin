import Foundation
import Testing
@testable import Shiori

private let preview = GoodreadsPreview.preview

@Suite("The Goodreads choices")
struct GoodreadsChoicesTests {
    @Test("tick every new and held row, and leave the uncertain to the reader")
    func ticksNewAndHeld() {
        let choices = GoodreadsChoices(preview: preview)

        #expect(choices.keys.contains("red-rising"))
        #expect(choices.keys.contains("nom-du-vent"))
        #expect(!choices.keys.contains("sorceleur"))
    }

    @Test("count only what the import writes: neither the held nor the same books")
    func countsWhatIsWritten() {
        var choices = GoodreadsChoices(preview: preview)
        let written = preview.newRows.count
        #expect(choices.importedCount(in: preview) == written)

        choices.keys.insert("sorceleur")
        choices.sameBooks.insert("sorceleur")
        #expect(choices.importedCount(in: preview) == written)

        choices.sameBooks.remove("sorceleur")
        #expect(choices.importedCount(in: preview) == written + 1)
    }

    @Test("offer to keep from friends only the rows that make a new book")
    func locksOnlyNewBooks() {
        var choices = GoodreadsChoices(preview: preview)
        let row = { (key: String) in preview.rows.first { $0.key == key }! }

        #expect(choices.addsBook(row("trois-corps")))
        #expect(!choices.addsBook(row("fondation")))
        choices.toRead = .pile
        #expect(choices.addsBook(row("fondation")))
        choices.keys.remove("fondation")
        #expect(!choices.addsBook(row("fondation")))
        choices.keys.insert("sorceleur")
        choices.sameBooks.insert("sorceleur")
        #expect(!choices.addsBook(row("sorceleur")))
    }

    @Test("share nothing locks every row to import, and sends only the ticked")
    func sharesNothing() {
        var choices = GoodreadsChoices(preview: preview)
        choices.shareNothing(true, of: preview)

        #expect(choices.sharesNothing(of: preview))
        #expect(choices.hidden.contains("sorceleur"))
        #expect(!choices.hiddenKeys.contains("sorceleur"))
        choices.shareNothing(false, of: preview)
        #expect(choices.hiddenKeys.isEmpty)
    }

    @Test("a row said to be a book already held does not count in share nothing")
    func sameBookIsNotJudged() {
        var choices = GoodreadsChoices(preview: preview)
        choices.shareNothing(true, of: preview)
        choices.hidden.remove("sorceleur")
        #expect(!choices.sharesNothing(of: preview))

        choices.sameBooks.insert("sorceleur")
        #expect(choices.sharesNothing(of: preview))
    }

    @Test("an export of wishes alone has nothing to keep from friends")
    func wishesCannotBeHidden() {
        let wishes = GoodreadsPreview(
            rows: preview.rows.filter { $0.key == "la-horde" || $0.key == "fondation" },
            readCount: 0, readingCount: 0, toReadCount: 2, droppedCount: 0,
            ratedCount: 0, datedCount: 0, reviewedCount: 0
        )
        var choices = GoodreadsChoices(preview: wishes)
        choices.shareNothing(true, of: wishes)

        #expect(!choices.canShareNothing(of: wishes))
        #expect(!choices.sharesNothing(of: wishes))
        choices.toRead = .pile
        #expect(choices.canShareNothing(of: wishes))
        #expect(choices.sharesNothing(of: wishes))
    }
}

@Suite("A Goodreads row")
struct GoodreadsRowTests {
    private func row(_ key: String) -> GoodreadsRow {
        preview.rows.first { $0.key == key }!
    }

    @Test("lands on the wishlist or the pile as the reader chose, a given-up book dropped")
    func landsWhereChosen() {
        #expect(row("fondation").status(toRead: .wishlist) == nil)
        #expect(row("fondation").status(toRead: .pile) == .toRead)
        #expect(row("trois-corps").status(toRead: .wishlist) == .dropped)
        #expect(row("morning-star").status(toRead: .wishlist) == .reading)
        #expect(row("fondation").caption(toRead: .wishlist) == String(localized: "Envie"))
    }
}

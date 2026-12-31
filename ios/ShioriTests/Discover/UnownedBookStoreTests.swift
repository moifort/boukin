import Foundation
import Testing
@testable import Shiori

struct UnownedBookStoreTests {
    private let lizzie = Release.Seller(name: "Lizzie", url: URL(string: "https://www.lizzie.audio/livre/seul-sur-mars")!)
    private let page = URL(string: "https://www.audible.fr/pd/B0HNPC2DBH")!

    private func release(_ format: ReleaseFormat, isbn13: String? = nil, storeURL: URL? = nil) -> Release {
        Release(
            key: "seul-sur-mars", title: "Seul sur Mars", authors: ["Andy Weir"], releaseFormat: format,
            state: .announced, isbn13: isbn13, storeURL: storeURL
        )
    }

    @Test func aReleaseSoldByNeitherStoreIsOrderedFromTheSellerNamed() {
        var recording = release(.audiobook)
        #expect(recording.store == nil)

        recording.seller = lizzie

        #expect(recording.store == UnownedBookStore(url: lizzie.url, seller: .named("Lizzie")))
    }

    @Test func audibleAndAmazonComeBeforeAnyOtherSeller() {
        var recording = release(.audiobook, storeURL: page)
        recording.seller = lizzie
        var book = release(.book, storeURL: page)
        book.seller = lizzie

        #expect(recording.store?.seller == .audible)
        #expect(book.store?.seller == .amazon)
    }

    @Test func aVolumeOfASagaIsOrderedAsItsPageAndItsCardSay() {
        var printed = DiscoveredVolume(number: 7, release: release(.book))
        #expect(printed.store(isAudio: false, author: "Andy Weir") == nil)

        printed.release.seller = lizzie
        #expect(printed.store(isAudio: false, author: "Andy Weir")?.seller == .named("Lizzie"))

        printed.release.isbn13 = "9782017227311"
        #expect(printed.store(isAudio: false, author: "Andy Weir")?.seller == .amazon)
    }

    /// A seller named has no link among the facts: the button leads there.
    @Test func onlyAudibleAndAmazonCloseTheFacts() {
        #expect(UnownedBookStore(url: page, seller: .audible).factLink?.id == "audible")
        #expect(UnownedBookStore(url: page, seller: .amazon).factLink?.id == "amazon")
        #expect(UnownedBookStore(url: page, seller: .named("Lizzie")).factLink == nil)
    }

    /// What the app kept of a release before it knew who announces it.
    @Test func aReleaseKeptWithNeitherStillReads() throws {
        let kept = try JSONEncoder().encode(release(.book))
        #expect(!String(decoding: kept, as: UTF8.self).contains("announcer"))
        #expect(try JSONDecoder().decode(Release.self, from: kept) == release(.book))
    }
}

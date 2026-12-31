import Foundation
import Testing
@testable import Shiori

/// How the wishlist files and labels an edition awaited: by the page it was
/// awaited from, under its day, greyed when it cannot be had yet.
struct WishlistShelvesTests {
    private func edition(
        _ id: String,
        state: AwaitedState,
        date: String? = nil,
        bookId: String? = "book",
        awaitedAt: Date? = Date(timeIntervalSince1970: 1_000),
        recommendedBy: String? = nil,
        seenAt: Date? = nil,
        availableSince: Date? = nil
    ) -> AwaitedEdition {
        var edition = AwaitedEdition(
            id: id, format: .audiobook, state: state, title: id, originalTitle: id,
            originalLanguage: .en, authors: ["Author"], date: date, coverURL: nil,
            storeURL: nil, awaitedAt: awaitedAt, bookId: bookId, ownerId: "me"
        )
        edition.recommendedBy = recommendedBy
        edition.seenAt = seenAt
        edition.availableSince = availableSince
        return edition
    }

    @Test func anEditionIsFiledUnderThePageItWasAwaitedFrom() {
        #expect(edition("own", state: .unannounced).source == .library)
        #expect(edition("friend", state: .unannounced, recommendedBy: "Sophie").source == .friend)
        #expect(edition("scan", state: .unannounced, bookId: nil).source == .scan)
        // Awaited from the reader's own shelf, whoever they say recommended it.
        var advised = edition("own", state: .unannounced, recommendedBy: "Marie")
        advised.recommendation = BookRecommendation(recommenderName: "Marie")
        #expect(advised.source == .library)
    }

    @Test func aDatedEditionStaysBrightUnderItsDay() {
        let dated = edition("dated", state: .announced, date: "2099-02-12")
        #expect(!dated.isUnavailable)
        #expect(dated.wishlistCaption == ReleaseDateText.short("2099-02-12"))
    }

    @Test func anEditionWithNoDayIsUnavailable() {
        let unannounced = edition("none", state: .unannounced)
        #expect(unannounced.isUnavailable)
        #expect(unannounced.wishlistCaption == String(localized: "Indisponible"))
        #expect(edition("undated", state: .announced).isUnavailable)
    }

    @Test func anEditionOutIsAWishLikeAnyOther() {
        let out = edition("out", state: .available, date: "2026-12-04")
        #expect(!out.isUnavailable)
        #expect(out.wishlistCaption == nil)
        let fromFriend = edition("friend", state: .available, date: "2026-12-04", recommendedBy: "Marie Curie")
        #expect(WishlistEntry.edition(fromFriend).foot(in: .source(.friend)) == WishlistFoot(text: "Marie"))
        var fantasy = out
        fantasy.release.genre = .fantasy
        #expect(WishlistEntry.edition(fantasy).foot(in: .source(.library)) == WishlistFoot(text: BookGenre.fantasy.shortLabel))
        // No genre kept: the day it was awaited, never an empty foot.
        let awaitedAt = Date(timeIntervalSince1970: 1_000)
        #expect(
            WishlistEntry.edition(out).foot(in: .source(.library))
                == WishlistFoot(text: awaitedAt.formatted(.dateTime.day().month(.abbreviated)))
        )
    }

    // MARK: - A cover's foot, rail by rail

    private func wish(
        _ origin: Wish.Origin, label: String? = nil, genre: BookGenre? = nil, wishedAt: Date = Date(timeIntervalSince1970: 1_000)
    ) -> WishlistEntry {
        .wish(Wish(
            id: "w", title: "Dune", authors: ["Frank Herbert"], format: .book, language: nil,
            seriesName: nil, volume: nil, coverURL: nil, isbn13: nil, genre: genre, origin: origin,
            originLabel: label, friendId: nil, wishedAt: wishedAt
        ))
    }

    @Test func whatCanBeHadSaysSinceWhen() {
        let now = Date(timeIntervalSince1970: 1_000_000)
        func daysAgo(_ days: Double) -> Date { now.addingTimeInterval(-days * 86_400) }
        let rail = WishlistRail.availability(.available)
        #expect(wish(.discovery, wishedAt: daysAgo(6)).foot(in: rail, now: now).text == String(localized: "Il y a \(6)j"))
        #expect(wish(.discovery, wishedAt: now).foot(in: rail, now: now).text == String(localized: "Aujourd'hui"))
        // An edition counts from the day it came out, not the day it was awaited.
        let out = WishlistEntry.edition(edition("out", state: .available, awaitedAt: daysAgo(9), availableSince: daysAgo(4)))
        #expect(out.foot(in: rail, now: now).text == String(localized: "Il y a \(4)j"))
    }

    @Test func whatIsNotOutSaysSinceWhenItWasAdded() {
        let now = Date(timeIntervalSince1970: 1_000_000)
        let none = WishlistEntry.edition(edition("none", state: .unannounced, awaitedAt: now.addingTimeInterval(-6 * 86_400)))
        #expect(none.foot(in: .availability(.undated), now: now).text == String(localized: "Il y a \(6)j"))
    }

    @Test func aFriendsRailSaysTheFirstNameAlone() {
        #expect(wish(.friend, label: "Marie-Christine Dupont").foot(in: .source(.friend)).text == "Marie-Christine")
    }

    @Test func anAwardsRailSaysTheAward() {
        #expect(wish(.award, label: "Hugo 2022").foot(in: .source(.award)).text == "Hugo 2022")
        // Wished before the year was kept: the award's name, short.
        #expect(wish(.award, label: LiteraryAward.hugo.name).foot(in: .source(.award)).text == "Hugo")
    }

    @Test func anAuthorsRailSaysTheInitialAndSurname() {
        #expect(wish(.author).foot(in: .source(.author)).text == "F. Herbert")
    }

    @Test func theLibraryDiscoveriesScansAndGoodreadsSayTheGenre() {
        for source in [WishlistSource.library, .discovery, .scan, .goodreads] {
            #expect(wish(.scan, genre: .scienceFiction).foot(in: .source(source)).text == String(localized: "SF"))
        }
        let day = Date(timeIntervalSince1970: 1_000).formatted(.dateTime.day().month(.abbreviated))
        #expect(wish(.scan).foot(in: .source(.scan)).text == day)
    }

    @Test func anAnnouncedEditionSaysItsReleaseDayInEveryRail() {
        let dated = WishlistEntry.edition(edition("dated", state: .announced, date: "2099-02-12", recommendedBy: "Léa"))
        let release = WishlistFoot(text: ReleaseDateText.short("2099-02-12"))
        #expect(dated.foot(in: .availability(.dated)) == release)
        #expect(dated.foot(in: .recommended) == release)
        #expect(dated.foot(in: .source(.friend)) == release)
    }

    @Test func anEditionNotToBeHadSaysWhatItsRailSays() {
        let greyed = WishlistEntry.edition(edition("none", state: .unannounced, recommendedBy: "Léa Martin"))
        #expect(greyed.foot(in: .source(.friend)) == WishlistFoot(text: "Léa"))
        #expect(greyed.foot(in: .source(.friend)).text != String(localized: "Indisponible"))
    }

    // MARK: - A cover's foot in the "Livres" mosaic

    @Test func theMosaicSaysWhatItsWayInSays() {
        #expect(wish(.friend, label: "Léa Martin").mosaicFoot == WishlistFoot(text: "Léa"))
        #expect(wish(.award, label: "Hugo 2027").mosaicFoot == WishlistFoot(text: "Hugo 2027"))
        #expect(wish(.award, label: LiteraryAward.hugo.name).mosaicFoot == WishlistFoot(text: "Hugo"))
        #expect(wish(.author).mosaicFoot == WishlistFoot(text: "F. Herbert"))
        for origin in [Wish.Origin.discovery, .scan, .goodreads] {
            #expect(wish(origin, genre: .scienceFiction).mosaicFoot == WishlistFoot(text: BookGenre.scienceFiction.shortLabel))
        }
        var mine = edition("mine", state: .unannounced)
        mine.release.genre = .fantasy
        #expect(WishlistEntry.edition(mine).mosaicFoot == WishlistFoot(text: BookGenre.fantasy.shortLabel))
        let friend = edition("friend", state: .unannounced, recommendedBy: "Léa Martin")
        #expect(WishlistEntry.edition(friend).mosaicFoot == WishlistFoot(text: "Léa"))
    }

    // MARK: - A cover's foot in the home's rail

    @Test func theHomeRailSaysWhereABookCameFromNeverItsGenre() {
        #expect(wish(.friend, label: "Camille").homeFoot == "Camille")
        #expect(wish(.discovery, genre: .scienceFiction).homeFoot == WishlistSource.discovery.caption())
        var mine = edition("mine", state: .unannounced)
        mine.release.genre = .fantasy
        #expect(WishlistEntry.edition(mine).homeFoot == WishlistSource.library.caption())
        let friend = edition("friend", state: .unannounced, recommendedBy: "Camille")
        #expect(WishlistEntry.edition(friend).homeFoot == "Camille")
    }

    @Test func theHomeRailSaysAnAnnouncedEditionsDay() {
        let dated = WishlistEntry.edition(edition("dated", state: .announced, date: "2099-02-12", recommendedBy: "Camille"))
        #expect(dated.homeFoot == ReleaseDateText.short("2099-02-12"))
    }

    // MARK: - The mosaic after the calendar

    @Test func theMosaicSaysAnAnnouncedEditionsDayAfterTheCalendar() {
        let dated = WishlistEntry.edition(edition("dated", state: .announced, date: "2099-02-12"))
        #expect(dated.mosaicFoot == WishlistFoot(text: ReleaseDateText.short("2099-02-12")))
    }

    @Test func theMosaicNeverLeavesAFootEmpty() {
        let day = Date(timeIntervalSince1970: 1_000).formatted(.dateTime.day().month(.abbreviated))
        #expect(wish(.discovery).mosaicFoot.text == day)
        #expect(wish(.friend).mosaicFoot.text == day)
        // An edition awaited from an award: the server keeps no prize name.
        var awarded = edition("awarded", state: .unannounced)
        awarded.origin = .award
        #expect(WishlistEntry.edition(awarded).mosaicFoot.text == day)
        var byAuthor = edition("author", state: .unannounced)
        byAuthor.origin = .author
        #expect(WishlistEntry.edition(byAuthor).mosaicFoot.text == "Author")
    }

    @Test func aWayInListsEverythingLatestFirst() {
        func at(_ seconds: TimeInterval) -> Date { Date(timeIntervalSince1970: seconds) }
        let wish = Wish(
            id: "wish", title: "Dune", authors: ["Frank Herbert"], format: .book, language: nil,
            seriesName: nil, volume: nil, coverURL: nil, isbn13: nil, origin: .friend,
            originLabel: "Léa Martin", friendId: nil, wishedAt: at(1_000)
        )
        let list = Wishlist(wishes: [wish], awaited: [
            edition("none-new", state: .unannounced, awaitedAt: at(5_000), recommendedBy: "Léa"),
            edition("dated", state: .announced, date: "2099-02-12", awaitedAt: at(4_000), recommendedBy: "Léa"),
            edition("out", state: .available, awaitedAt: at(3_000), recommendedBy: "Léa"),
            edition("none-old", state: .unannounced, awaitedAt: at(2_000), recommendedBy: "Léa"),
        ])
        let rail = list.narrowed(source: .friend).entries.map(\.id)
        // What is not to be had yet keeps its place: the latest added first.
        #expect(rail == ["edition-none-new", "edition-dated", "edition-out", "edition-none-old", "wish-wish"])
        // "Livres" narrowed to it lists them in the same order.
        #expect(list.narrowed(source: .friend).months().flatMap { $0.entries.map(\.id) } == rail)
    }

    @Test func recommendersGroupTheListLatestRecommendedFirstTheRestLast() {
        func at(_ seconds: TimeInterval) -> Date { Date(timeIntervalSince1970: seconds) }
        let scanned = Wish(
            id: "scanned", title: "Piranesi", authors: ["Susanna Clarke"], format: .book, language: nil,
            seriesName: nil, volume: nil, coverURL: nil, isbn13: nil, genre: .fantasy, origin: .scan,
            originLabel: "@lecturesdelea", friendId: nil, wishedAt: at(6_000)
        )
        let discovered = Wish(
            id: "discovered", title: "Silo", authors: ["Hugh Howey"], format: .book, language: nil,
            seriesName: nil, volume: nil, coverURL: nil, isbn13: nil, origin: .discovery,
            originLabel: nil, friendId: nil, wishedAt: at(5_000)
        )
        let list = Wishlist(wishes: [scanned, discovered], awaited: [
            edition("lea-new", state: .available, awaitedAt: at(4_000), recommendedBy: "Léa"),
            edition("tok-old", state: .available, awaitedAt: at(3_000), recommendedBy: "@lecturesdelea"),
            edition("lea-old", state: .available, awaitedAt: at(2_000), recommendedBy: "Léa"),
            edition("blank", state: .available, awaitedAt: at(1_000), recommendedBy: " "),
        ])
        let sections = list.recommenders()
        #expect(sections.map(\.title) == ["@lecturesdelea", "Léa", "Sans conseil"])
        #expect(sections.map { $0.entries.map(\.id) } == [
            ["wish-scanned", "edition-tok-old"],
            ["edition-lea-new", "edition-lea-old"],
            ["wish-discovered", "edition-blank"],
        ])
        // Under a recommender the foot says the genre; the rest keeps its rail's word.
        #expect(sections[0].entries[0].foot(in: sections[0].rail!).text == BookGenre.fantasy.shortLabel)
        #expect(sections[2].rail == nil)
        // "Conseillés": those someone recommended, a handle whole, a friend by first name.
        #expect(list.recommended.map(\.id) == ["wish-scanned", "edition-lea-new", "edition-tok-old", "edition-lea-old"])
        #expect(WishlistEntry.recommenderLabel("Léa Martin") == "Léa")
        #expect(WishlistEntry.recommenderLabel("@lecturesdelea") == "@lecturesdelea")
    }

    @Test func anEditionAwaitedFromAScanOpensItsAccountAFriendsDoesNot() {
        var scanned = edition("scan", state: .unannounced, bookId: nil, recommendedBy: "@lecturesdelea")
        scanned.origin = .scan
        var friend = edition("friend", state: .unannounced, recommendedBy: "Léa")
        friend.origin = .friend
        #expect(Wishlist(awaited: [scanned]).recommenders().map(\.account) == ["@lecturesdelea"])
        #expect(Wishlist(awaited: [friend]).recommenders().map(\.account) == [nil])
    }

    @Test func aWayInWithNothingToBeHadYetStillHasItsBooks() {
        let list = Wishlist(awaited: [
            edition("scan-a", state: .unannounced, bookId: nil),
            edition("scan-b", state: .unannounced, bookId: nil),
        ])
        #expect(list.sources == [.scan])
        #expect(list.narrowed(source: .scan).entries.count == 2)
    }

    @Test func everyBookSitsInOneSectionAlone() {
        let list = Wishlist(wishes: [wished("wish", at: Date(timeIntervalSince1970: 1_000))], awaited: [
            edition("none", state: .unannounced),
            // Announced without a day, or for one gone by with nothing out:
            // no day to wait for.
            edition("undated", state: .announced),
            edition("late", state: .announced, date: "2020-01-01"),
            edition("dated", state: .announced, date: "2099-02-12"),
            edition("out", state: .available),
        ])
        #expect(Set(list.narrowed(availability: .available).entries.map(\.id)) == ["wish-wish", "edition-out"])
        #expect(list.narrowed(availability: .dated).entries.map(\.id) == ["edition-dated"])
        #expect(list.narrowed(availability: .undated).entries.map(\.id) == ["edition-none", "edition-undated", "edition-late"])
        #expect(list.narrowed(availability: nil) == list)
    }

    @Test func everySourceIsWordedForOneBook() {
        let words: [WishlistSource: String] = [
            .library: String(localized: "Bibliothèque"),
            .friend: String(localized: "Un ami"),
            .discovery: String(localized: "Découverte"),
            .award: String(localized: "Primé"),
            .author: String(localized: "Auteur"),
            .scan: String(localized: "Scanné"),
            .goodreads: "Goodreads",
        ]
        for source in WishlistSource.allCases { #expect(source.caption() == words[source]) }
        #expect(WishlistSource.award.caption(award: "Prix Hugo") == "Prix Hugo")
    }

    @Test func aSharedScreenshotSaysItsNetwork() {
        var shared = edition("shared", state: .unannounced, bookId: nil)
        #expect(WishlistEntry.edition(shared).homeFoot == String(localized: "Scanné"))
        shared.sharedOn = .tiktok
        #expect(WishlistEntry.edition(shared).homeFoot == "TikTok")
        shared.sharedOn = .other
        #expect(WishlistEntry.edition(shared).homeFoot == String(localized: "Partagé"))

        var wish = Wish(
            id: "wish", title: "Dune", authors: [], format: .book, language: nil, seriesName: nil,
            volume: nil, coverURL: nil, isbn13: nil, origin: .scan, originLabel: "@lecturesdelea",
            friendId: nil, wishedAt: .now
        )
        #expect(wish.originCaption == String(localized: "Scanné"))
        #expect(wish.bookOrigin.kind == .scan)
        wish.sharedOn = .instagram
        #expect(wish.originCaption == "Instagram")
        #expect(wish.bookOrigin.kind == .share)
    }

    @Test func anEditionStaysAtTheDayItWasAwaited() {
        let seen = Date(timeIntervalSince1970: 5_000)
        #expect(edition("seen", state: .announced, seenAt: seen).addedAt == Date(timeIntervalSince1970: 1_000))
        #expect(edition("never", state: .unannounced).addedAt == Date(timeIntervalSince1970: 1_000))
    }

    private func wished(_ id: String, at date: Date) -> Wish {
        Wish(
            id: id, title: id, authors: ["Author"], format: .book, language: nil,
            seriesName: nil, volume: nil, coverURL: nil, isbn13: nil, origin: .discovery,
            originLabel: nil, friendId: nil, wishedAt: date
        )
    }

    @Test func recentlyAddedKeepsAnEditionAlreadyOut() {
        let now = Date(timeIntervalSince1970: 10_000)
        let list = Wishlist(awaited: [
            edition("waiting", state: .unannounced, awaitedAt: now.addingTimeInterval(-1)),
            edition("out", state: .available, awaitedAt: now, availableSince: now),
        ])
        #expect(list.recentlyAdded.map(\.id) == ["edition-out", "edition-waiting"])
    }

    @Test func recentlyAddedReachesBackAsFarAsTheListGoes() {
        let now = Date(timeIntervalSince1970: 10_000_000)
        let list = Wishlist(wishes: [wished("old", at: now.addingTimeInterval(-40 * 86_400))])
        #expect(list.recentlyAdded.map(\.id) == ["wish-old"])
    }

    @Test func recentlyAddedKeepsTheTenLatestNewestFirst() {
        let wishes = (0..<6).map { wished("w\($0)", at: Date(timeIntervalSince1970: Double($0 * 2) * 1_000)) }
        let editions = (0..<6).map {
            edition("e\($0)", state: .announced, awaitedAt: Date(timeIntervalSince1970: Double($0 * 2 + 1) * 1_000))
        }
        let list = Wishlist(wishes: wishes, awaited: editions)
        #expect(list.recentlyAdded.map(\.id) == [
            "edition-e5", "wish-w5", "edition-e4", "wish-w4", "edition-e3",
            "wish-w3", "edition-e2", "wish-w2", "edition-e1", "wish-w1",
        ])
    }

    @Test func whatCanBeHadLeadsWithTheLastHadAndKeepsTwenty() {
        func at(_ seconds: Double) -> Date { Date(timeIntervalSince1970: seconds * 1_000) }
        // Awaited first, out last: the day it came out is what files it.
        let out = edition("out", state: .available, awaitedAt: at(1), availableSince: at(50))
        let list = Wishlist(wishes: (0..<25).map { wished("w\($0)", at: at(Double($0 + 2))) }, awaited: [out])
        #expect(list.rail(.available).map(\.id) == ["edition-out"] + (6..<25).reversed().map { "wish-w\($0)" })
    }

    @Test func whatIsAnnouncedComesSoonestFirstADayBeforeItsMonthAlone() {
        let list = Wishlist(awaited: ["2099-03-01", "2099", "2099-02", "2099-02-12", "2099-02-28"].map {
            edition($0, state: .announced, date: $0)
        })
        #expect(list.rail(.dated).map(\.id) == [
            "edition-2099-02-12", "edition-2099-02-28", "edition-2099-02", "edition-2099-03-01", "edition-2099",
        ])
    }

    @Test func whatIsNotOutLeadsWithTheLastAdded() {
        let list = Wishlist(awaited: (0..<3).map {
            edition("e\($0)", state: .unannounced, awaitedAt: Date(timeIntervalSince1970: Double($0) * 1_000))
        })
        #expect(list.rail(.undated).map(\.id) == ["edition-e2", "edition-e1", "edition-e0"])
    }

    @Test func everyRailKeepsTwenty() {
        let list = Wishlist(awaited: (0..<25).flatMap { index in
            let day = String(format: "%02d", index + 1)
            return [
                edition("dated-\(day)", state: .announced, date: "2099-01-\(day)"),
                edition("none-\(day)", state: .unannounced, recommendedBy: "Léa"),
            ]
        })
        #expect(list.rail(.dated).map(\.id) == (1...20).map { "edition-dated-" + String(format: "%02d", $0) })
        #expect(list.rail(.undated).count == 20)
        #expect(list.recommendedRail.count == 20)
        #expect(list.recommended.count == 25)
    }

    @Test func aGenreAloneIsAPillOnlyOncePicked() {
        #expect([BookGenre.fantasy].pills(picked: nil).isEmpty)
        #expect([BookGenre.fantasy].pills(picked: .fantasy) == [.fantasy])
        // Its last book gone, the pills stay to let it go.
        #expect([BookGenre.fantasy].pills(picked: .crime) == [.fantasy])
        #expect([BookGenre.fantasy, .crime].pills(picked: nil) == [.fantasy, .crime])
    }

    @Test func aWayInNarrowsTheEditionsToo() {
        let list = Wishlist(awaited: [
            edition("own", state: .unannounced),
            edition("friend", state: .unannounced, recommendedBy: "Sophie"),
        ])
        #expect(list.narrowed(source: .friend).awaited.map(\.id) == ["friend"])
        #expect(list.sources == [.library, .friend])
    }
}

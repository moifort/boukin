import Foundation
import Testing
@testable import Shiori

struct KnownPersonTests {
    private let camille = KnownPerson(name: "Camille", recommended: 3, gave: 1, avatarHero: "ALICE")
    private let marc = KnownPerson(name: "Marc Dubois", recommended: 5)
    private let mother = KnownPerson(name: "Maman", gave: 3)
    private let account = KnownPerson(name: "@lecturesdelea", recommended: 4, isAccount: true)
    private let friend = KnownPerson(name: "Hugo", avatarHero: "KVOTHE")

    private var everyone: [KnownPerson] { [friend, mother, camille, account, marc] }

    @Test func whoeverPlayedThePartComesFirstAndAFriendNeverNamedLast() {
        let recommenders = everyone.suggested(as: .recommender, naming: "").map(\.name)
        #expect(recommenders == ["Marc Dubois", "@lecturesdelea", "Camille", "Maman", "Hugo"])
    }

    @Test func anAccountIsNoGiverUntilItGaveABook() {
        #expect(everyone.suggested(as: .giver, naming: "").map(\.name) == ["Maman", "Camille", "Marc Dubois", "Hugo"])

        var generous = account
        generous.gave = 1
        #expect([generous].suggested(as: .giver, naming: "") == [generous])
        #expect([account].suggested(as: .giver, naming: "@LecturesDeLea") == [account])
    }

    @Test func theLastChosenLeadsThoseWhoPlayedThePart() {
        var chosen = camille
        chosen.markChosen(as: .recommender, at: .now)
        #expect([marc, chosen].suggested(as: .recommender, naming: "").first == chosen)
    }

    @Test func aFriendNoBookNamesAnyMoreComesAfterThoseOneDoes() {
        var former = friend
        former.lastChosen = .now
        #expect([former, mother].suggested(as: .recommender, naming: "") == [mother, former])
    }

    @Test func whoeverTheFieldNamesLeads() {
        #expect(everyone.suggested(as: .recommender, naming: "  hugo ").first == friend)
    }

    @Test func typingKeepsTheNamesWhoseWordsStartThatWay() {
        let people = [marc, mother, KnownPerson(name: "Jean-Clément Roy"), account]
        #expect(people.narrowed(by: "ma").map(\.name) == ["Marc Dubois", "Maman"])
        #expect(people.narrowed(by: "dub").map(\.name) == ["Marc Dubois"])
        #expect(people.narrowed(by: "CLE").map(\.name) == ["Jean-Clément Roy"])
        #expect(people.narrowed(by: "lect").map(\.name) == ["@lecturesdelea"])
        #expect(people.narrowed(by: "zz").isEmpty)
    }

    @Test func nothingTypedOrAWholeNameKeepsEverybody() {
        #expect(everyone.narrowed(by: " ") == everyone)
        #expect(everyone.narrowed(by: "cAmille") == everyone)
    }

    @Test func aFriendWearsTheirOwnAvatarBeforeAContactsPortrait() {
        let portrait = Data([1])
        var named = camille
        named.portrait = portrait
        #expect(named.avatar == .hero(.alice))

        var contact = marc
        contact.portrait = portrait
        #expect(contact.avatar == .pickedPhoto(portrait))
        #expect(marc.avatar == .initials)

        contact.avatarColor = "PINK"
        #expect(contact.avatar == .tinted(.pink))
    }
}

@MainActor
struct KnownPeopleTests {
    nonisolated private static let marc = KnownPerson(name: "Marc Dubois", recommended: 1)

    private func client(
        calls: Calls = Calls(),
        failing: Flag = Flag(),
        kept: [String: [KnownPerson]] = [:],
        answers: @escaping @Sendable () -> [KnownPerson] = { [marc] }
    ) -> KnownPeopleClient {
        KnownPeopleClient(
            fetch: {
                calls.record("fetch")
                if failing.isOn { throw Boom() }
                return answers()
            },
            read: { kept[$0] },
            write: { people, account in calls.record("write \(people.count) of \(account)") }
        )
    }

    @Test func anAccountOpensOnWhatWasKeptAndLeavesNobodyBehind() {
        let known = KnownPeople(client: client(kept: ["me": [Self.marc]]))

        known.open(for: "me")
        #expect(known.people == [Self.marc])

        known.open(for: nil)
        #expect(known.people.isEmpty)

        known.open(for: "somebody else")
        #expect(known.people.isEmpty)
    }

    @Test func everySheetAsksTheServerOnceAtATime() async {
        let calls = Calls()
        let known = KnownPeople(client: client(calls: calls))
        known.open(for: "me")

        let first = known.refresh()
        known.refresh()
        await first?.value
        #expect(calls.all.filter { $0 == "fetch" }.count == 1)

        await known.refresh()?.value
        #expect(calls.all.filter { $0 == "fetch" }.count == 2)
    }

    @Test func nobodySignedInAsksNothing() async {
        let calls = Calls()
        let known = KnownPeople(client: client(calls: calls))
        await known.refresh()?.value
        #expect(calls.all.isEmpty)
    }

    @Test func aFailureKeepsThePeopleAndTheNextSheetAsksAgain() async {
        let failing = Flag()
        failing.isOn = true
        let known = KnownPeople(client: client(failing: failing, kept: ["me": [Self.marc]], answers: { [] }))
        known.open(for: "me")

        await known.refresh()?.value
        #expect(known.people == [Self.marc])

        failing.isOn = false
        await known.refresh()?.value
        #expect(known.people.isEmpty)
    }

    @Test func aPortraitFollowsTheNameWhateverTheSpellingTheServerKeeps() async {
        let portrait = Data([1, 2])
        let known = KnownPeople(client: client(answers: { [KnownPerson(name: "Léa Martin", gave: 2)] }))
        known.open(for: "me")
        known.remember("lea martin", portrait: portrait, as: .giver)

        await known.refresh()?.value

        #expect(known.people.map(\.name) == ["Léa Martin"])
        #expect(known.people.first?.portrait == portrait)
        #expect(known.people.first?.lastChosen != nil)
    }

    @Test func namingSomeoneAgainWithoutAPortraitKeepsTheirs() {
        let known = KnownPeople(client: client())
        known.open(for: "me")
        known.remember("Marc Dubois", portrait: Data([1]), as: .giver)
        known.remember("Marc Dubois", portrait: nil, as: .recommender)

        #expect(known.people.count == 1)
        #expect(known.people.first?.portrait == Data([1]))
        #expect(known.people.first?.gave == 1)
        #expect(known.people.first?.recommended == 1)
    }

    @Test func someoneTheServerNoLongerNamesLeaves() async {
        let known = KnownPeople(client: client(answers: { [] }))
        known.open(for: "me")
        known.remember("Marc Dubois", portrait: nil, as: .giver)
        try? await Task.sleep(for: .milliseconds(5))

        await known.refresh()?.value
        #expect(known.people.isEmpty)
    }

    @Test func whatWasNamedWhileTheServerAnswersStays() async {
        let (answers, server) = AsyncStream.makeStream(of: [KnownPerson].self)
        let known = KnownPeople(client: KnownPeopleClient(
            fetch: {
                for await people in answers { return people }
                throw Boom()
            },
            read: { _ in nil }, write: { _, _ in }
        ))
        known.open(for: "me")
        let refresh = known.refresh()
        known.remember("Maman", portrait: nil, as: .giver)
        known.remember("Marc Dubois", portrait: nil, as: .giver)
        server.yield([Self.marc])
        await refresh?.value

        #expect(known.people.map(\.name) == ["Marc Dubois", "Maman"])
        #expect(known.people.first?.recommended == 1)
        #expect(known.people.first?.gave == 1)
    }

    @Test func aNameOnABookWearsTheFaceOfItsShortcut() {
        let friend = KnownPerson(name: "Jean-Claude", avatarHero: "ADAMSBERG")
        let account = KnownPerson(name: "@lecturesdelea", isAccount: true)
        let known = KnownPeople(client: client(kept: ["me": [friend, account, Self.marc]]))
        known.open(for: "me")

        #expect(known.avatar(of: "jean-claude") == .hero(.adamsberg))
        #expect(known.avatar(of: "Marc Dubois") == .initials)
        // An account wears its picture, and nobody lends a face to a stranger.
        #expect(known.avatar(of: "@lecturesdelea") == nil)
        #expect(known.avatar(of: "Sophie") == nil)
        #expect(known.avatar(of: nil) == nil)
    }

    @Test func aCoversPillWearsAnAccountsPictureToo() {
        let picture = URL(string: "https://example.com/lea.jpg")
        let account = KnownPerson(name: "@lecturesdelea", isAccount: true, pictureURL: picture)
        let faceless = KnownPerson(name: "Sam’s Books", isAccount: true)
        let friend = KnownPerson(name: "Jean-Claude", avatarHero: "ADAMSBERG")
        let known = KnownPeople(client: client(kept: ["me": [account, faceless, friend]]))
        known.open(for: "me")

        #expect(known.pillFace(of: "@LecturesDeLea") == picture.map(AccountAvatar.photo))
        #expect(known.pillFace(of: "Jean-Claude") == .hero(.adamsberg))
        #expect(known.pillFace(of: "Sam’s Books") == nil)
        #expect(known.pillFace(of: "Sophie") == nil)
        #expect(known.pillFace(of: nil) == nil)
    }

    @Test func aPictureItsPageFoundReachesTheAccountsPillAlone() {
        let picture = URL(string: "https://example.com/sam.jpg")
        let account = KnownPerson(name: "Sam’s Books", isAccount: true)
        let known = KnownPeople(client: client(kept: ["me": [account, Self.marc]]))
        known.open(for: "me")

        known.keepPicture(picture, of: "sam’s books")
        known.keepPicture(picture, of: "Marc Dubois")
        known.keepPicture(picture, of: "Sophie")

        #expect(known.pillFace(of: "Sam’s Books") == picture.map(AccountAvatar.photo))
        #expect(known.people.map(\.pictureURL) == [picture, nil])

        known.keepPicture(nil, of: "Sam’s Books")
        #expect(known.pillFace(of: "Sam’s Books") == nil)
    }

    @Test func aPictureSignedAgainIsNotWrittenAgain() async {
        let account = KnownPerson(name: "@lea", isAccount: true, pictureURL: Self.signed("lea", "1"))
        let calls = Calls()
        let known = KnownPeople(client: client(calls: calls, kept: ["me": [account]]))
        known.open(for: "me")

        known.keepPicture(Self.signed("lea", "2"), of: "@lea")
        #expect(known.people.first?.pictureURL == Self.signed("lea", "2"))
        known.keepPicture(Self.signed("other", "3"), of: "@lea")
        try? await Task.sleep(for: .milliseconds(50))
        #expect(calls.all == ["write 1 of me"])
    }

    @Test func aPictureItsPageShowedWhileTheServerAnswersStays() async {
        let (answers, server) = AsyncStream.makeStream(of: [KnownPerson].self)
        let known = KnownPeople(client: KnownPeopleClient(
            fetch: {
                for await people in answers { return people }
                throw Boom()
            },
            read: { _ in nil }, write: { _, _ in }
        ))
        known.open(for: "me")
        let refresh = known.refresh()
        known.keepPicture(Self.signed("lea", "1"), of: "@lea")
        server.yield([KnownPerson(name: "@lea", isAccount: true)])
        await refresh?.value

        #expect(known.pillFace(of: "@lea") == Self.signed("lea", "1").map(AccountAvatar.photo))
    }

    @Test func anOldLinkToAPictureIsAskedForAgain() async {
        let account = KnownPerson(name: "@lea", isAccount: true, pictureURL: Self.signed("lea", "1"))
        let known = KnownPeople(client: client(answers: { [account, Self.marc] }))
        known.open(for: "me")
        await known.recognize(["@lea"])?.value

        let later = Date.now.addingTimeInterval(20 * 60)
        #expect(known.recognize(["@lea"]) == nil)
        // Marc wears no picture: nothing of his expires.
        #expect(known.recognize(["Marc Dubois"], now: later) == nil)
        #expect(known.recognize(["@lea"], now: later) != nil)
    }

    nonisolated private static func signed(_ picture: String, _ signature: String) -> URL? {
        URL(string: "https://storage.googleapis.com/b/\(picture)?X-Goog-Signature=\(signature)")
    }

    @Test func aPageAsksOnceASessionAndAgainForSomebodyNew() async {
        let calls = Calls()
        let known = KnownPeople(client: client(calls: calls, kept: ["me": [Self.marc]]))
        known.open(for: "me")
        func asked() -> Int { calls.all.filter { $0 == "fetch" }.count }

        #expect(known.recognize([nil, " "]) == nil)

        await known.recognize(["Marc Dubois", nil])?.value
        #expect(asked() == 1)
        #expect(known.recognize(["marc dubois"]) == nil)

        await known.recognize(["Marc Dubois", "Sophie"])?.value
        #expect(asked() == 2)
        // The server does not know her: asking again would answer the same.
        #expect(known.recognize(["Sophie"]) == nil)
    }

    @Test func aPortraitHeldForAScanWaitsForItsBook() async {
        let arrived = Flag()
        let known = KnownPeople(client: client(answers: { arrived.isOn ? [Self.marc] : [] }))
        known.open(for: "me")
        known.hold(Data([3]), for: "marc dubois")
        #expect(known.people.isEmpty)

        await known.refresh()?.value
        #expect(known.people.isEmpty)

        arrived.isOn = true
        await known.refresh()?.value
        #expect(known.people.first?.portrait == Data([3]))
    }
}

import Foundation
import Testing
@testable import Shiori

@MainActor
struct ScanDeskTests {
    /// A desk with a book under review.
    private func reviewing(_ desk: ScanDesk) async -> ScanSession {
        desk.begin(.title("Dune"), client: .preview)
        let session = desk.open!
        await session.viewModel.lookUp(title: "Dune")
        return session
    }

    @Test func aReviewPutAwayIsTakenUpAgainAsItWasLeft() async throws {
        let desk = ScanDesk()
        let session = await reviewing(desk)
        let draft = try #require(session.viewModel.draft)
        session.edits(of: draft).draft.title = "Dune, corrected"
        session.edits(of: draft).scrollOffset = 240

        #expect(desk.putAway(session.id))
        #expect(desk.open == nil)
        #expect(desk.paused.map(\.cover?.title) == ["Dune, corrected"])

        desk.resume(session.id)
        #expect(desk.open === session)
        #expect(desk.paused.isEmpty)
        #expect(session.edits(of: draft).scrollOffset == 240)
    }

    @Test func aScanWithNoBookYetEndsRatherThanWaits() {
        let desk = ScanDesk()
        desk.begin(.camera, client: .preview)
        desk.putAway(desk.open!.id)
        #expect(desk.open == nil)
        #expect(desk.paused.isEmpty)
    }

    @Test func theLatestPutAwayIsInFrontAndOneIsGivenUpAlone() async {
        let desk = ScanDesk()
        let first = await reviewing(desk)
        desk.putAway(first.id)
        let second = await reviewing(desk)
        desk.putAway(second.id)
        #expect(desk.paused.map(\.id) == [second.id, first.id])
        desk.dismiss(second.id)
        #expect(desk.paused.map(\.id) == [first.id])
    }

    @Test func nothingIsTakenUpOverAnOpenScan() async {
        let desk = ScanDesk()
        let first = await reviewing(desk)
        desk.putAway(first.id)
        let second = await reviewing(desk)
        desk.resume(first.id)
        #expect(desk.open === second)
        #expect(desk.paused.map(\.id) == [first.id])
    }

    // A photo slow to come down, chosen before the review was taken up.
    @Test func aScanBegunOverAReviewPutsItAway() async {
        let desk = ScanDesk()
        let session = await reviewing(desk)
        desk.begin(.title("Hyperion"), client: .preview)
        #expect(desk.open !== session)
        #expect(desk.paused.map(\.id) == [session.id])
    }

    @Test func aBookAddedTicksThenLeaves() async {
        let gate = AsyncStream.makeStream(of: Void.self)
        let desk = ScanDesk(hold: { for await _ in gate.stream {} })
        let session = await reviewing(desk)
        let landing = Task { await desk.land(.book(.preview), from: session.id) }
        await eventually { !desk.landings.isEmpty }
        #expect(desk.open == nil)
        #expect(desk.landings.map(\.id) == [session.id])
        gate.continuation.finish()
        await landing.value
        #expect(desk.landings.isEmpty)
    }

    // Saved behind a review put away meanwhile, and after a newer scan opened.
    @Test func aLateAnswerLandsWithoutClosingTheScanOpenedSince() async {
        let gate = AsyncStream.makeStream(of: Void.self)
        let desk = ScanDesk(hold: { for await _ in gate.stream {} })
        let first = await reviewing(desk)
        desk.putAway(first.id)
        let second = await reviewing(desk)
        let landing = Task { await desk.land(.book(.preview), from: first.id) }
        await eventually { !desk.landings.isEmpty }
        #expect(desk.open === second)
        #expect(desk.paused.isEmpty)
        gate.continuation.finish()
        await landing.value
    }

    @Test func anAnswerToAScanClosedSinceLeadsNowhere() async {
        let desk = ScanDesk(hold: {})
        let session = await reviewing(desk)
        desk.close(session.id)
        await desk.land(.book(.preview), from: session.id)
        #expect(desk.landings.isEmpty)
        #expect(!desk.close(session.id))
    }
}

struct OwnedCopyFateTests {
    private func draft(_ media: Set<BookMedium> = [.print], isbn13: String? = nil, format: BookFormat = .book) -> BookDraft {
        var draft = BookDraft(title: "Dune", authors: ["Frank Herbert"])
        draft.media = BookMedium.allCases.filter(media.contains)
        draft.isbn13 = isbn13
        draft.format = format
        return draft
    }

    private func copy(_ media: [BookMedium], isbn13: String? = nil) -> Book {
        var copy = Book(id: "copy", title: "Dune", authors: ["Frank Herbert"], isbn13: isbn13, status: .read)
        copy.media = media
        return copy
    }

    @Test func aMediumTheCopyLacksJoinsIt() {
        let fate = OwnedCopyFate(of: draft(), beside: copy([.digital]))
        #expect(fate == .joins([.print]))
        #expect(fate.bringsAMedium)
    }

    @Test func theSameIsbnIsTheSameEditionAndAnotherASecondCopy() {
        #expect(OwnedCopyFate(of: draft(isbn13: "9782266320481"), beside: copy([.print], isbn13: "9782266320481")) == .sameEdition)
        let second = OwnedCopyFate(of: draft(isbn13: "9782266320481"), beside: copy([.print]))
        #expect(second == .secondCopy)
        #expect(!second.bringsAMedium)
    }

    @Test func aRecordingNeverJoinsABook() {
        #expect(OwnedCopyFate(of: draft(format: .audiobook), beside: copy([.digital])) == .secondCopy)
    }
}

struct HeldLineTests {
    private let now = Date(timeIntervalSince1970: 1_798_455_600)

    @Test func theYearIsSaidOnlyWhenItIsNotThisOne() {
        var copy = Book(id: "copy", title: "Dune", authors: [], status: .toRead)
        copy.addedAt = now.addingTimeInterval(-30 * 86400)
        let thisYear = HeldLine.copy(copy, now: now)
        copy.addedAt = now.addingTimeInterval(-500 * 86400)
        let earlier = HeldLine.copy(copy, now: now)
        #expect(!thisYear.contains("2026"))
        #expect(earlier.contains("2025"))
    }

    @Test func aCopyWithNoDateSaysItsStatusAlone() {
        let copy = Book(id: "copy", title: "Dune", authors: [], status: .read)
        #expect(HeldLine.copy(copy, now: now) == copy.status.label)
    }
}

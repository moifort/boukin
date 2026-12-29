import Foundation
import Testing
@testable import Shiori

@MainActor
struct WishlistArrivalsTests {
    private let draft = BookDraft(title: "Station Eleven", authors: ["Emily St. John Mandel"])
    private let other = BookDraft(title: "Piranesi", authors: ["Susanna Clarke"])

    /// Holds whoever waits on it until it is opened.
    private final class Gate: Sendable {
        private let stream: AsyncStream<Void>
        private let continuation: AsyncStream<Void>.Continuation
        init() { (stream, continuation) = AsyncStream.makeStream(of: Void.self) }
        func open() { continuation.finish() }
        func wait() async { for await _ in stream {} }
    }

    private nonisolated static func answer(_ draft: BookDraft, _ format: ReleaseFormat) -> AwaitedEdition {
        .pending(format: format, of: BookDraft(title: "\(draft.title), found", authors: draft.authors))
    }

    @Test func aBookShowsWhileItIsLookedUpThenAsAddedThenLeaves() async {
        let lookup = Gate(), hold = Gate(), calls = Calls()
        let arrivals = WishlistArrivals(hold: { await hold.wait() }, await: { draft, format in
            calls.record("\(draft.title) \(format.rawValue)")
            await lookup.wait()
            return Self.answer(draft, format)
        })

        let adding = Task { await arrivals.add(draft, format: .audiobook) }
        await eventually { !arrivals.items.isEmpty }
        #expect(arrivals.items.map(\.state) == [.searching])
        #expect(arrivals.items.map(\.isDismissable) == [false])

        lookup.open()
        await eventually { arrivals.items.first?.state.isAdded == true }
        #expect(arrivals.items.map(\.isDismissable) == [true])
        guard case let .added(edition) = arrivals.items.first?.state else {
            Issue.record("not added")
            return
        }
        #expect(edition.cover.title == "Station Eleven, found")

        hold.open()
        await adding.value
        #expect(arrivals.items.isEmpty)
        #expect(calls.all == ["Station Eleven \(ReleaseFormat.audiobook.rawValue)"])
    }

    @Test func aRequestThatFailedStaysAndIsSentAgain() async {
        let answers = Flag(), calls = Calls()
        let arrivals = WishlistArrivals(hold: {}, await: { draft, format in
            calls.record(draft.title)
            guard answers.isOn else { throw Boom() }
            return Self.answer(draft, format)
        })

        await arrivals.add(draft, format: .book)
        #expect(arrivals.items.map(\.state) == [.failed])
        #expect(arrivals.items.map(\.isDismissable) == [true])
        // The cover says it: no alert over whatever the reader does now.
        #expect(arrivals.retryError == nil)

        let id = arrivals.items[0].id
        await arrivals.retry(id)
        #expect(arrivals.items.map(\.state) == [.failed])
        #expect(arrivals.retryError != nil)

        answers.isOn = true
        await arrivals.retry(id)
        #expect(arrivals.items.isEmpty)
        #expect(arrivals.retryError == nil)
        #expect(calls.all.count == 3)
    }

    @Test func aFailedOneIsSwipedAwayAndTheOthersStay() async {
        let arrivals = WishlistArrivals(await: { _, _ in throw Boom() })
        await arrivals.add(draft, format: .book)
        await arrivals.add(draft, format: .audiobook)
        #expect(arrivals.items.map(\.format) == [.audiobook, .book])
        arrivals.dismiss(arrivals.items[0].id)
        #expect(arrivals.items.map(\.format) == [.book])
    }

    @Test func theSameBookAskedTwiceIsSentOnce() async {
        let lookup = Gate(), calls = Calls()
        let arrivals = WishlistArrivals(hold: {}, await: { draft, format in
            calls.record(draft.title)
            await lookup.wait()
            return Self.answer(draft, format)
        })
        let adding = Task { await arrivals.add(draft, format: .book) }
        await eventually { !calls.all.isEmpty }
        await arrivals.add(draft, format: .book)
        #expect(arrivals.items.count == 1)
        lookup.open()
        await adding.value
        #expect(calls.all == ["Station Eleven"])
    }

    @Test func oneThatLandsComesInFrontOfThoseStillLookedUp() async {
        let slow = Gate(), hold = Gate()
        let arrivals = WishlistArrivals(hold: { await hold.wait() }, await: { draft, format in
            if draft.title == "Piranesi" { await slow.wait() }
            return Self.answer(draft, format)
        })
        let later = Task { await arrivals.add(other, format: .book) }
        await eventually { arrivals.items.count == 1 }
        let first = Task { await arrivals.add(draft, format: .book) }
        await eventually { arrivals.items.first?.state.isAdded == true }
        #expect(arrivals.items.map(\.draft.title) == ["Station Eleven", "Piranesi"])

        // The second lands during the first's turn: behind it, not gone.
        slow.open()
        await eventually { arrivals.items.allSatisfy(\.state.isAdded) }
        #expect(arrivals.items.map(\.draft.title) == ["Station Eleven", "Piranesi"])

        hold.open()
        await first.value
        await later.value
        #expect(arrivals.items.isEmpty)
    }
}

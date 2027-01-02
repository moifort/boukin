import Foundation
import Testing
@testable import Shiori

@Suite("The queue's order kept on the iPhone")
struct ListeningQueueOrderTests {
    private func store() -> ListeningQueueOrder {
        ListeningQueueOrder(defaults: UserDefaults(suiteName: "queue-order-\(UUID().uuidString)")!)
    }

    private func entry(_ asin: String, underWay: Bool) -> ListeningQueueEntry {
        ListeningQueueEntry(
            title: ListeningTitle(asin: asin, title: asin, subtitle: nil, coverURL: nil, bookID: "book-\(asin)"),
            heard: underWay ? 10 : nil,
            isUnderWay: underWay
        )
    }

    @Test("the server's order stands until the reader orders the queue")
    func serverOrderFirst() {
        let entries = [entry("A", underWay: true), entry("B", underWay: false)]
        #expect(store().applied(to: entries).map(\.id) == ["A", "B"])
    }

    @Test("the order dragged holds, the pile's part included")
    func draggedOrderHolds() {
        let order = store()
        order.save([entry("C", underWay: false), entry("A", underWay: true), entry("B", underWay: false)])

        let answered = [entry("A", underWay: true), entry("B", underWay: false), entry("C", underWay: false)]
        #expect(order.applied(to: answered).map(\.id) == ["C", "A", "B"])
    }

    @Test("unseen titles follow the ordered list in the server's exact order, regardless of status")
    func newcomers() {
        let order = store()
        order.save([entry("A", underWay: true), entry("B", underWay: false)])

        let answered = [
            entry("P_RANKED", underWay: false),
            entry("N", underWay: true),
            entry("A", underWay: true),
            entry("B", underWay: false),
            entry("P", underWay: false),
        ]
        #expect(order.applied(to: answered).map(\.id) == ["A", "B", "P_RANKED", "N", "P"])
    }

    @Test("a pile book put first stays ahead of titles under way that were never ordered")
    func pileBookFirstBeatsUnseenUnderWay() {
        let order = store()
        order.putFirst("VOIE")

        let answered = [
            entry("FIREMANE", underWay: true),
            entry("CHAMPS", underWay: true),
            entry("VOIE", underWay: false),
            entry("ROUTE", underWay: false),
        ]
        #expect(order.applied(to: answered).map(\.id) == ["VOIE", "FIREMANE", "CHAMPS", "ROUTE"])
    }

    @Test("a title playing during a drag does not jump ahead of the dragged queue later")
    func draggedQueueBeatsPreviouslyPlayingTitle() {
        let order = store()
        order.save([
            entry("VOIE", underWay: false),
            entry("CHAMPS", underWay: true),
            entry("ROUTE", underWay: false),
        ])

        let answered = [
            entry("FIREMANE", underWay: true),
            entry("CHAMPS", underWay: true),
            entry("VOIE", underWay: false),
            entry("ROUTE", underWay: false),
        ]
        #expect(order.applied(to: answered).map(\.id) == ["VOIE", "CHAMPS", "ROUTE", "FIREMANE"])
    }

    @Test("a title played next goes first")
    func putFirst() {
        let order = store()
        order.save([entry("A", underWay: true), entry("B", underWay: false)])
        order.putFirst("B")
        #expect(order.saved == ["B", "A"])
    }

    @Test("an order the server has not taken waits to be sent")
    func pending() {
        let order = store()
        order.setPending(["book-A"])
        #expect(order.pending == ["book-A"])
        order.setPending(nil)
        #expect(order.pending == nil)
    }

    @MainActor
    @Test("reorder sends both pile and in-progress books to the server and updates player.queue immediately")
    func playerReorderSendsWholeList() async throws {
        let firemane = entry("FIREMANE", underWay: true)
        let current = entry("CURRENT", underWay: true)
        let voie = entry("VOIE", underWay: false)
        let champs = entry("CHAMPS", underWay: true)
        let all = [firemane, current, champs, voie]
        let sent = SentOrder()
        let client = ListeningClient(
            start: { _ in throw URLError(.notConnectedToInternet) },
            contentKey: { _, _ in Data() },
            savePosition: { _, _, _ in },
            queue: { after in all.filter { $0.id != after } },
            order: { ids in sent.record(ids) }
        )
        let player = AudiblePlayer(
            client: client,
            defaults: UserDefaults(suiteName: "queue-player-\(UUID().uuidString)")!
        )
        defer { player.stop() }

        player.play(firemane.title)
        await player.reorder([voie, current, champs])

        #expect(player.queue?.map(\.id) == ["VOIE", "CURRENT", "CHAMPS"])
        #expect(sent.last == ["book-VOIE", "book-CURRENT", "book-CHAMPS"])

        player.play(current.title)
        #expect(player.queue?.map(\.id) == ["VOIE", "CHAMPS"])

        let next = try await player.upNext()
        #expect(next.map(\.id) == ["VOIE", "CHAMPS", "FIREMANE"])
        #expect(player.queue?.map(\.id) == ["VOIE", "CHAMPS", "FIREMANE"])
    }

    @MainActor
    @Test("queuedNext puts a pile book first in both player.queue and upNext")
    func playerQueuedNextBeatsUnderWay() async throws {
        let firemane = entry("FIREMANE", underWay: true)
        let current = entry("CURRENT", underWay: true)
        let voie = entry("VOIE", underWay: false)
        let all = [firemane, current, voie]
        let client = ListeningClient(
            start: { _ in throw URLError(.notConnectedToInternet) },
            contentKey: { _, _ in Data() },
            savePosition: { _, _, _ in },
            queue: { after in all.filter { $0.id != after } }
        )
        let player = AudiblePlayer(
            client: client,
            defaults: UserDefaults(suiteName: "queue-player-\(UUID().uuidString)")!
        )
        defer { player.stop() }

        player.play(current.title)
        await player.loadQueue()
        #expect(player.queue?.map(\.id) == ["FIREMANE", "VOIE"])

        player.queuedNext(voie.id)
        #expect(player.queue?.map(\.id) == ["VOIE", "FIREMANE"])

        let next = try await player.upNext()
        #expect(next.map(\.id) == ["VOIE", "FIREMANE"])
    }

    @MainActor
    @Test("the front's order wins and is promoted to the server when the server disagrees")
    func frontOrderPromotedToServerOnMismatch() async throws {
        let suite = UserDefaults(suiteName: "queue-promote-\(UUID().uuidString)")!
        let order = ListeningQueueOrder(defaults: suite)
        let current = entry("CURRENT", underWay: true)
        let voie = entry("VOIE", underWay: false)
        let champs = entry("CHAMPS", underWay: true)
        let route = entry("ROUTE", underWay: false)
        // Front already holds the reader's order, with no pending flag (e.g.
        // from before the server ranked pile books, or after an offline queueNext).
        order.save([voie, champs, route])

        let sent = SentOrder()
        let serverOrder = [champs, voie, route]
        let client = ListeningClient(
            start: { _ in throw URLError(.notConnectedToInternet) },
            contentKey: { _, _ in Data() },
            savePosition: { _, _, _ in },
            queue: { after in ([current] + serverOrder).filter { $0.id != after } },
            order: { ids in sent.record(ids) }
        )
        let player = AudiblePlayer(client: client, defaults: suite)
        defer { player.stop() }

        player.play(current.title)
        let loaded = try await player.upNext()

        #expect(loaded.map(\.id) == ["VOIE", "CHAMPS", "ROUTE"])
        #expect(sent.calls == [["book-VOIE", "book-CHAMPS", "book-ROUTE"]])
        #expect(order.pending == nil)
    }

    @MainActor
    @Test("no order mutation is sent when the server already matches the front")
    func noRedundantSyncWhenServerMatches() async throws {
        let suite = UserDefaults(suiteName: "queue-match-\(UUID().uuidString)")!
        let order = ListeningQueueOrder(defaults: suite)
        let current = entry("CURRENT", underWay: true)
        let voie = entry("VOIE", underWay: false)
        let champs = entry("CHAMPS", underWay: true)
        order.save([voie, champs])

        let sent = SentOrder()
        let client = ListeningClient(
            start: { _ in throw URLError(.notConnectedToInternet) },
            contentKey: { _, _ in Data() },
            savePosition: { _, _, _ in },
            queue: { after in [current, voie, champs].filter { $0.id != after } },
            order: { ids in sent.record(ids) }
        )
        let player = AudiblePlayer(client: client, defaults: suite)
        defer { player.stop() }

        player.play(current.title)
        let loaded = try await player.upNext()

        #expect(loaded.map(\.id) == ["VOIE", "CHAMPS"])
        #expect(sent.calls.isEmpty)
    }
}

private final class SentOrder: @unchecked Sendable {
    private let lock = NSLock()
    private var stored: [[String]] = []
    var last: [String] { lock.withLock { stored.last ?? [] } }
    var calls: [[String]] { lock.withLock { stored } }
    func record(_ ids: [String]) { lock.withLock { stored.append(ids) } }
}

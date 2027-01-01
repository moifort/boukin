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

    @Test("unseen titles follow the ordered list, those under way before those of the pile")
    func newcomers() {
        let order = store()
        order.save([entry("A", underWay: true), entry("B", underWay: false)])

        let answered = [
            entry("N", underWay: true), entry("A", underWay: true),
            entry("B", underWay: false), entry("P", underWay: false),
        ]
        #expect(order.applied(to: answered).map(\.id) == ["A", "B", "N", "P"])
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

    @Test("En cours is sent alone, the pile's titles left out")
    func readingPart() {
        let entries = [
            entry("A", underWay: true), entry("P", underWay: false),
            entry("B", underWay: true), entry("Q", underWay: false),
        ]
        #expect(ListeningQueueOrder.readingPart(of: entries).map(\.id) == ["A", "B"])
        #expect(ListeningQueueOrder.readingPart(of: [entry("Q", underWay: false)]).isEmpty)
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
    @Test("upNext keeps the dragged next book ahead of a title that was playing during the drag")
    func playerUpNextKeepsDraggedOrder() async throws {
        let firemane = entry("FIREMANE", underWay: true)
        let current = entry("CURRENT", underWay: true)
        let voie = entry("VOIE", underWay: false)
        let champs = entry("CHAMPS", underWay: true)
        let all = [firemane, current, champs, voie]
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

        player.play(firemane.title)
        await player.reorder([current, voie, champs])
        player.play(current.title)

        let next = try await player.upNext()
        #expect(next.map(\.id) == ["VOIE", "CHAMPS", "FIREMANE"])
    }

    @MainActor
    @Test("queuedNext puts a pile book first even when the queue was never dragged")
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
        player.queuedNext(voie.id)

        let next = try await player.upNext()
        #expect(next.map(\.id) == ["VOIE", "FIREMANE"])
    }
}

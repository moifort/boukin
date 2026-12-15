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

    @Test("a title taken up since comes first, one shelved since comes last")
    func newcomers() {
        let order = store()
        order.save([entry("A", underWay: true), entry("B", underWay: false)])

        let answered = [
            entry("N", underWay: true), entry("A", underWay: true),
            entry("B", underWay: false), entry("P", underWay: false),
        ]
        #expect(order.applied(to: answered).map(\.id) == ["N", "A", "B", "P"])
    }

    @Test("a title played next goes first")
    func putFirst() {
        let order = store()
        order.save([entry("A", underWay: true), entry("B", underWay: false)])
        order.putFirst("B")
        #expect(order.saved == ["B", "A"])
    }

    @Test("En cours is sent down to its last title under way")
    func readingPart() {
        let entries = [
            entry("A", underWay: true), entry("P", underWay: false),
            entry("B", underWay: true), entry("Q", underWay: false),
        ]
        #expect(ListeningQueueOrder.readingPart(of: entries).map(\.id) == ["A", "P", "B"])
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
}

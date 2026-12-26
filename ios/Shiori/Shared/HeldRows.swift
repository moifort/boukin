import Foundation

extension Array where Element: Identifiable {
    /// A list read again, with the rows the reader just acted on put back
    /// where they stood: the server no longer offers them, but they leave when
    /// their button says so, not under the reader's finger.
    func keeping(_ held: [Element], asIn shown: [Element]) -> [Element] {
        var rows = self
        // First to last, whatever the order they were acted on.
        let placed = held
            .map { row in (row, shown.firstIndex { $0.id == row.id } ?? Int.max) }
            .sorted { $0.1 < $1.1 }
        for (row, index) in placed where !rows.contains(where: { $0.id == row.id }) {
            rows.insert(row, at: Swift.min(index, rows.count))
        }
        return rows
    }
}

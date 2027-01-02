import SwiftUI

/// Whom the reader blocked. Loaded with the settings: their row only stands
/// while there is somebody to unblock.
@MainActor
@Observable
final class BlockedReadersViewModel {
    private(set) var readers: [BlockedReader] = []
    /// Counts, per reader, the unblockings the server turned down.
    private(set) var refusals: [BlockedReader.ID: Int] = [:]

    private let client: SettingsClient
    /// Unblocked on this phone: a list asked for before still holds them.
    private var unblocked: Set<BlockedReader.ID> = []
    /// A reply overtaken by a later one is dropped.
    private var generation = 0

    init(client: SettingsClient) {
        self.client = client
    }

    func load() async {
        generation += 1
        let current = generation
        do {
            let answered = try await client.blockedReaders()
            guard current == generation else { return }
            withAnimation(.smooth) { readers = answered.filter { !unblocked.contains($0.id) } }
        } catch {
            if !isCancellation(error) { _ = reportError(error) }
        }
    }

    /// The row leaves on the tap, and comes back to its place with a shake if
    /// the server did not take it.
    func unblock(_ userId: BlockedReader.ID) async {
        guard let place = readers.firstIndex(where: { $0.id == userId }) else { return }
        let reader = readers[place]
        unblocked.insert(userId)
        withAnimation(.smooth) { _ = readers.remove(at: place) }
        do {
            try await client.unblock(userId)
        } catch {
            unblocked.remove(userId)
            if !readers.contains(where: { $0.id == userId }) {
                withAnimation(.smooth) { readers.insert(reader, at: min(place, readers.count)) }
            }
            guard !isCancellation(error) else { return }
            _ = reportError(error)
            // Once the row is back: one that appears already counted does not shake.
            try? await Task.sleep(for: .milliseconds(350))
            refusals[userId, default: 0] += 1
        }
    }
}

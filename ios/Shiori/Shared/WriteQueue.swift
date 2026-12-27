import Foundation

/// The writes of one book, sent one after the other: a choice, taken back while
/// it was still on its way, then another, reach the server in the order they
/// were made, while the button says the last one at once.
@MainActor
final class WriteQueue {
    typealias Write = Task<Bool, Never>

    private var last: [String: Write] = [:]

    /// - Parameters:
    ///   - undoes: takes back the write before it: refused, that one left
    ///     nothing to take back, and nothing is sent.
    ///   - write: asks the server, and says whether it took it.
    func send(_ key: String, undoes: Bool = false, _ write: @escaping @MainActor () async -> Bool) -> Write {
        let previous = last[key]
        let sent = Task {
            if let previous, await !previous.value, undoes { return true }
            return await write()
        }
        last[key] = sent
        return sent
    }

    func isBusy(_ key: String) -> Bool { last[key] != nil }

    /// Waits for the write. Says whether the button must go back to what it
    /// said before: refused, with no later choice standing over it.
    func isRefused(_ sent: Write, _ key: String) async -> Bool {
        let accepted = await sent.value
        guard last[key] == sent else { return false }
        last[key] = nil
        return !accepted
    }
}

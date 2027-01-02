import SwiftUI

/// The books ticked on a shelf photo, brought in and prepared after the sheet
/// has closed. Each one is added at once from what its spine printed — it
/// lands in the library with its title and a cover or a stand-in — then the AI
/// writes its page: summary, genre, the right cover. The pill over the tab bar
/// counts the books prepared, « Import IA · 8/20 », and dissolves at the end.
///
/// Owned by the app rather than a screen, so closing the sheet or changing
/// tabs never stops it. A book the AI cannot describe yet (no free search
/// left this month and nothing in the free catalogues) is counted all the
/// same: its page says « Fiche IA à venir » and is described on a later
/// opening. A new shelf while one is running joins the same count.
@MainActor
@Observable
final class AIImport {
    static let shared = AIImport()

    #if DEBUG
    /// A showcase capture of the import half done: `-showcase-ai-import 8/20`.
    private init() {
        guard Showcase.isOn,
              let parts = UserDefaults.standard.string(forKey: "showcase-ai-import")?
                  .split(separator: "/").compactMap({ Int($0) }),
              parts.count == 2
        else { return }
        prepared = parts[0]
        total = parts[1]
    }
    #else
    private init() {}
    #endif

    /// Books handed in since the pill appeared.
    private(set) var total = 0
    /// Books added and described, or given up on.
    private(set) var prepared = 0

    var isRunning: Bool { total > 0 && prepared < total }

    /// What the pill reads.
    var label: String { String(localized: "Import IA · \(prepared)/\(total)") }

    /// Five descriptions side by side: adding already landed the whole batch in
    /// one mutation, so each worker only waits on its own BnF or web lookup.
    private static let parallel = 5
    private var describeQueue: [String] = []
    private var workers = 0

    typealias AddBatch = @Sendable ([DetectedBook]) async throws -> [Book]
    typealias Describe = @Sendable (_ id: String) async throws -> Book

    func start(
        _ books: [DetectedBook],
        addBatch: @escaping AddBatch,
        describe: @escaping Describe = { try await BookAPI.describe(id: $0) }
    ) {
        guard !books.isEmpty else { return }
        if !isRunning { total = 0; prepared = 0 }
        total += books.count
        Task { await enqueue(books, addBatch: addBatch, describe: describe) }
    }

    /// Adds the whole selection in one batch (retried once on failure), then
    /// fans out the AI descriptions across `parallel` workers.
    private func enqueue(
        _ books: [DetectedBook],
        addBatch: @escaping AddBatch,
        describe: @escaping Describe
    ) async {
        let added: [Book]
        do {
            added = try await addBatch(books)
        } catch {
            guard let again = try? await addBatch(books) else {
                _ = reportError(error)
                withAnimation(.snappy) { prepared += books.count }
                return
            }
            added = again
        }
        var alreadyDone = 0
        for book in added {
            track(.bookAdded(source: .shelf))
            if book.awaitingDescription {
                describeQueue.append(book.id)
            } else {
                alreadyDone += 1
            }
        }
        let unaccounted = max(0, books.count - added.count)
        if alreadyDone + unaccounted > 0 {
            withAnimation(.snappy) { prepared += alreadyDone + unaccounted }
        }
        while workers < Self.parallel, !describeQueue.isEmpty {
            workers += 1
            Task { await work(describe: describe) }
        }
    }

    private func work(describe: @escaping Describe) async {
        while !describeQueue.isEmpty {
            let id = describeQueue.removeFirst()
            do {
                _ = try await describe(id)
            } catch {
                _ = reportError(error)
            }
            withAnimation(.snappy) { prepared += 1 }
        }
        workers -= 1
    }
}

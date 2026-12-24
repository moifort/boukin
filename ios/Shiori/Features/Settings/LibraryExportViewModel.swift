import Foundation

/// Where the export of the library stands, as its row draws it.
enum LibraryExportState: Equatable {
    case ready
    /// Neither book nor wish: nothing to export.
    case empty
    case preparing
    case failed
}

/// The file handed to the system's share sheet.
struct LibraryExportFile: Identifiable, Equatable {
    let url: URL
    var id: URL { url }

    /// Writes the export under the name the reader finds it by, "Boukin
    /// 2026-12-24.csv", in place of the one before: the file is the reader's
    /// library, so the app never keeps more than the last.
    @concurrent
    static func write(_ csv: String, on date: Date) async throws -> LibraryExportFile {
        let folder = URL.temporaryDirectory.appending(path: "library-export", directoryHint: .isDirectory)
        try? FileManager.default.removeItem(at: folder)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let day = date.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
        let url = folder.appending(path: "Boukin \(day).csv")
        try Data(csv.utf8).write(to: url, options: [.atomic, .completeFileProtection])
        return LibraryExportFile(url: url)
    }
}

/// "Exporter ma bibliothèque": reads the file when the reader asks for it, then
/// hands it to the system's share sheet.
@MainActor
@Observable
final class LibraryExportViewModel {
    private(set) var state: LibraryExportState = .ready
    /// The file ready to share.
    var file: LibraryExportFile?

    private let client: SettingsClient
    private let now: @Sendable () -> Date

    init(client: SettingsClient, now: @escaping @Sendable () -> Date = { .now }) {
        self.client = client
        self.now = now
    }

    /// Asked when the settings open. A failure leaves the row tappable: the
    /// export itself says when the server cannot be reached.
    func load() async {
        do {
            let isEmpty = try await client.libraryIsEmpty()
            // A tap may have come before the answer: its state stands.
            guard state == .ready || state == .empty else { return }
            state = isEmpty ? .empty : .ready
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
        }
    }

    func export() async {
        guard state == .ready || state == .failed else { return }
        state = .preparing
        do {
            file = try await LibraryExportFile.write(client.libraryCsv(), on: now())
            state = .ready
        } catch {
            guard !isCancellation(error) else {
                state = .ready
                return
            }
            _ = reportError(error)
            state = .failed
        }
    }
}

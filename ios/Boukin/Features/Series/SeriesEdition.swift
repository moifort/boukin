import Foundation

/// An edition of a saga: its language and whether it is read or heard. Each
/// is a catalogue of its own on the server.
struct SeriesEdition: Hashable, Identifiable, Sendable {
    let language: BookLanguage?
    let format: BookFormat

    var id: String { "\(language?.rawValue ?? "-")-\(format.rawValue)" }

    var isAudio: Bool { format == .audiobook }

    /// The id of this edition of the saga another id names: the saga's key,
    /// `--audio` for a recording, then its language after the `~`.
    func seriesId(from id: String) -> String {
        var saga = id
        if let at = saga.lastIndex(of: "~"), BookLanguage(rawValue: String(saga[saga.index(after: at)...])) != nil {
            saga = String(saga[..<at])
        }
        let audio = "--audio"
        if saga.hasSuffix(audio) { saga.removeLast(audio.count) }
        if isAudio { saga += audio }
        return language.map { "\(saga)~\($0.rawValue)" } ?? saga
    }
}

extension String {
    /// Whether this series id names the recording of a saga: its key ends in
    /// `--audio`, before the language.
    var heardSaga: Bool {
        let key = lastIndex(of: "~").map { String(self[..<$0]) } ?? self
        return key.hasSuffix("--audio")
    }
}

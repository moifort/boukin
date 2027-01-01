import SwiftUI

/// What a reader says is wrong with a book's page, picked in « Signaler une
/// erreur ». Each tells the nightly data catch-up where to look.
enum DataProblem: String, CaseIterable, Identifiable, Sendable {
    case missingSeries, wrongSeries, wrongBook, wrongSynopsis, wrongCover, wrongDetails, other

    var id: Self { self }

    var label: LocalizedStringKey {
        switch self {
        case .missingSeries: "Série manquante"
        case .wrongSeries: "Mauvaise série ou mauvais tome"
        case .wrongBook: "Mauvais livre"
        case .wrongSynopsis: "Résumé faux"
        case .wrongCover: "Mauvaise couverture"
        case .wrongDetails: "Informations fausses"
        case .other: "Autre"
        }
    }
}

/// Where the page was opened: a book of the reader's library, a friend's,
/// or one nobody here holds.
enum DataReportPlace: Sendable {
    case library, friend, discovery
}

/// The book a report is about, as its page showed it: what the catch-up
/// starts from.
struct DataReportSubject: Identifiable, Sendable {
    let book: Book
    let place: DataReportPlace

    var id: String { book.id }

    /// The record, for a book of a library: an id anywhere else is the
    /// page's own, and names nothing on the server.
    var bookId: String? { place == .discovery ? nil : book.id }
}

/// Sends a report: the live API in the app, nothing in a preview.
struct DataReporter: Sendable {
    var send: @Sendable (DataReportSubject, DataProblem, String?) async throws -> Void

    static let live = DataReporter { subject, problem, note in
        try await DataReportAPI.report(subject, problem: problem, note: note)
    }

    static let preview = DataReporter { _, _, _ in }
}

extension EnvironmentValues {
    /// Where « Signaler une erreur » sends, set by the app at its root.
    @Entry var dataReporter: DataReporter = .preview
}

extension View {
    /// « Signaler une erreur » for `subject`, sent where the app said.
    func dataReportSheet(_ subject: Binding<DataReportSubject?>) -> some View {
        modifier(DataReportSheetHost(subject: subject))
    }
}

private struct DataReportSheetHost: ViewModifier {
    @Binding var subject: DataReportSubject?
    @Environment(\.dataReporter) private var reporter

    func body(content: Content) -> some View {
        content.sheet(item: $subject) { subject in
            DataReportSheet { problem, note in
                try await reporter.send(subject, problem, note)
            }
        }
        // Opened once, from any page: its bubble has nothing left to say.
        .discoveryTipUsed(.reportError, when: subject != nil)
    }
}

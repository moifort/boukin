import Apollo
import Foundation

/// « Signaler une erreur »: the one write, which changes nothing the reader
/// sees, so no list is told to reload.
enum DataReportAPI {
    static func report(_ subject: DataReportSubject, problem: DataProblem, note: String?) async throws {
        let book = subject.book
        let input = ShioriGraphQL.ReportedBookInput(
            authors: book.authors,
            bookId: subject.bookId.map { .some($0) } ?? .none,
            format: .some(LibraryAPI.graphQLFormat(book.format)),
            isbn13: book.isbn13.map { .some($0) } ?? .none,
            language: book.language.map { .some(LibraryAPI.graphQLLanguage($0)) } ?? .none,
            publisher: book.publisher.map { .some($0) } ?? .none,
            seriesName: book.series.map { .some($0.name) } ?? .none,
            title: book.title,
            volume: book.series?.volume.map { .some($0) } ?? .none
        )
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.ReportDataErrorMutation(
                problem: .case(problem.graphQL),
                note: note.map { .some($0) } ?? .none,
                place: .case(subject.place.graphQL),
                book: input
            ),
            changesLibrary: false
        )
    }
}

private extension DataProblem {
    var graphQL: ShioriGraphQL.DataProblem {
        switch self {
        case .missingSeries: .missingSeries
        case .wrongSeries: .wrongSeries
        case .wrongBook: .wrongBook
        case .wrongSynopsis: .wrongSynopsis
        case .wrongCover: .wrongCover
        case .wrongDetails: .wrongDetails
        case .other: .other
        }
    }
}

private extension DataReportPlace {
    var graphQL: ShioriGraphQL.DataReportPlace {
        switch self {
        case .library: .library
        case .friend: .friend
        case .discovery: .discovery
        }
    }
}

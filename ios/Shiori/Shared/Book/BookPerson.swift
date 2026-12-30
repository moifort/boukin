import SwiftUI

/// Somebody a book's hero names and leads to: who wrote it, who reads it.
enum BookPerson: Hashable, Identifiable {
    case author(AuthorDestination)
    case narrator(NarratorDestination)

    var id: String {
        switch self {
        case let .author(author): "author-\(author.key)"
        case let .narrator(narrator): "narrator-\(narrator.key)"
        }
    }
}

extension EnvironmentValues {
    /// Opens the page of somebody the hero names, where the page itself hands
    /// no way to: every page of a book the reader does not hold, whose screen
    /// sets it with `bookPersonDestinations`. Nil draws the names alone.
    @Entry var openBookPerson: ((BookPerson) -> Void)? = nil
}

extension Book {
    /// Each author with the key of their page, for the hero to open it. Empty
    /// when the keys did not come with the book, or do not match its authors.
    var authorDestinations: [AuthorDestination] {
        guard let authorKeys, authorKeys.count == authors.count else { return [] }
        return zip(authorKeys, authors).map { AuthorDestination(key: $0, name: $1) }
    }

    /// Each narrator with the key of their page, for the hero to open it.
    /// Empty when the keys did not come with the book, or do not match.
    var narratorDestinations: [NarratorDestination] {
        guard let narratorKeys, narratorKeys.count == narrators.count else { return [] }
        return zip(narratorKeys, narrators).map { NarratorDestination(key: $0, name: $1) }
    }

    /// The preview's book by these people, each with a page to open.
    static func previewWithPeople(authors: [String] = ["Isaac Asimov"], narrators: [String] = []) -> Book {
        var book = Book(id: "people", title: "Fondation", authors: authors, status: .toRead)
        book.authorKeys = authors.map { $0.lowercased() }
        book.narrators = narrators
        book.narratorKeys = narrators.map { $0.lowercased() }
        return book
    }
}

import SwiftUI

/// The library's lists, named and drawn here alone, in the order they stand:
/// rows of the library page on a phone, of the sidebar on an iPad.
/// `LibraryShelves.lists` says which are offered.
enum LibraryList: CaseIterable, Identifiable {
    case books, series, authors, narrators, influencers, pile, wishlist
    var id: Self { self }

    var title: String {
        switch self {
        case .books: String(localized: "Livres")
        case .series: String(localized: "Séries")
        case .authors: String(localized: "Auteurs")
        case .narrators: String(localized: "Narrateurs")
        case .influencers: String(localized: "Influenceurs")
        case .pile: BookShelf.toRead.title
        case .wishlist: String(localized: "Liste d'envies")
        }
    }

    var image: Image {
        switch self {
        case .books: Image(systemName: "book.pages")
        case .series: Image(systemName: "square.stack")
        // The app's own quill (`Assets.xcassets/author`), drawn for the author
        // everywhere the app names one.
        case .authors: Image("author")
        case .narrators: Image(systemName: "music.mic")
        case .influencers: Image(systemName: "megaphone")
        case .pile: Image(systemName: "books.vertical")
        case .wishlist: Image(systemName: "bookmark")
        }
    }

    var destination: LibraryDestination {
        switch self {
        case .books: .shelf(.all)
        case .series: .seriesShelf()
        case .authors: .authors()
        case .narrators: .narrators()
        case .influencers: .influencers
        case .pile: .shelf(.toRead)
        case .wishlist: .wishlist
        }
    }

    /// The list a destination shows whole; nil for a page of its own, a book or
    /// a series, and for a shelf narrowed to a genre or a status.
    init?(_ destination: LibraryDestination) {
        switch destination {
        case let .shelf(.all, view, nil, _, _) where view.genre == nil: self = .books
        case .shelf(.toRead, _, nil, _, _): self = .pile
        case .seriesShelf(.all): self = .series
        case .authors: self = .authors
        case .narrators: self = .narrators
        case .influencers: self = .influencers
        case .wishlist: self = .wishlist
        default: return nil
        }
    }
}

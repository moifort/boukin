import Foundation

/// A book the reader does not hold and would like to: wished for from a
/// friend's shelf, a discovery, an award, an author's works or a scan. Never
/// on the shelf, counted or shared; it goes on its own once the library holds
/// the story.
struct Wish: Identifiable, Hashable, Codable, Sendable {
    /// Where the reader came across it.
    enum Origin: String, Codable, Sendable, Hashable {
        case friend, discovery, award, author, scan, goodreads
    }

    let id: String
    let title: String
    let authors: [String]
    let format: BookFormat
    let language: BookLanguage?
    let seriesName: String?
    let volume: Int?
    let coverURL: URL?
    let isbn13: String?
    /// Its genre, kept from the page it was wished from: what the pills
    /// narrow the list by.
    var genre: BookGenre? = nil
    let origin: Origin
    /// The friend's first name, the award's: what the cover is labelled with.
    let originLabel: String?
    let friendId: String?
    let wishedAt: Date
    /// For a scan, the network its screenshot was posted on, `other` for what
    /// was shared to the app from anywhere else. Nil for a cover photographed.
    var sharedOn: SocialPlatform? = nil

    /// Who recommended it and what they said of it, as the reader wrote them,
    /// else whom the scan's review named. Nil for a friend's book the reader
    /// wrote nothing of.
    var recommendation: BookRecommendation? = nil

    /// Who recommended it: whom the reader named, else the friend it was seen
    /// at, else whom the scan's review named, as the account that posted a
    /// shared screenshot.
    var recommendedBy: String? {
        recommendation?.recommenderName ?? (origin == .friend || origin == .scan ? originLabel : nil)
    }

    /// Under its cover in the pile and under its author on its page:
    /// where it came from — the friend's whole name, "Auteur", else the word
    /// its source has for one book ("Découverte", the award, "TikTok").
    var originCaption: String {
        switch origin {
        case .friend: originLabel ?? sourceCaption
        case .author: String(localized: "Auteur")
        case .discovery, .award, .scan, .goodreads: sourceCaption
        }
    }

    /// Drawn as the shelves draw a book, the "Audio" tag on a recording's cover.
    var cover: Book {
        Book(
            id: "wish-\(id)",
            title: title,
            authors: authors,
            format: format,
            language: language,
            coverURL: coverURL,
            status: .toRead
        )
    }

    /// What putting it on the shelf sends: the facts it was wished with. The
    /// server finds its saga again from its title and author.
    func draft(status: ReadingStatus) -> BookDraft {
        var draft = BookDraft(title: title, authors: authors)
        draft.format = format
        if format == .audiobook { draft.media = [] }
        draft.language = language
        draft.isbn13 = isbn13
        draft.coverURL = coverURL
        draft.status = status
        draft.origin = bookOrigin
        return draft
    }

    /// Where the book came from once it is on the shelf: where it was wished
    /// from, the wishlist being only the stop on the way.
    var bookOrigin: BookOrigin {
        switch origin {
        case .friend: BookOrigin(.friend, friendName: originLabel)
        case .discovery, .award: BookOrigin(.discover)
        case .author: BookOrigin(.author)
        case .scan: BookOrigin(sharedOn == nil ? .scan : .share)
        case .goodreads: BookOrigin(.goodreads)
        }
    }
}

extension SnapshotCache where Value == Wishlist {
    /// The one wishlist snapshot, shared by the wishlist screen and the pile's
    /// rail: whichever loaded last leaves it for the other to open on. Bump
    /// the version whenever `Wishlist` changes shape.
    static var wishlist: SnapshotCache<Wishlist> { SnapshotCache("wishlist", version: 4) }
}

/// Everything the reader would like and does not hold: the books wished for
/// and the editions awaited, cut into the sections the list draws.
struct Wishlist: Codable, Sendable, Hashable {
    var wishes: [Wish] = []
    var awaited: [AwaitedEdition] = []

    var isEmpty: Bool { wishes.isEmpty && awaited.isEmpty }

    /// How many covers the home's rail holds at most.
    static let recentlyAddedLimit = 10

    /// The last books that came onto the list, whatever they are: wished for
    /// or awaited, out or not, however long ago, the latest first.
    var recentlyAdded: [WishlistEntry] { Array(entries.prefix(Self.recentlyAddedLimit)) }

    /// The editions awaited that are out.
    var released: [AwaitedEdition] { awaited.filter { $0.state == .available } }
    /// Whether it holds a book a friend can buy now: "Idées cadeaux" is then
    /// a list to send.
    var hasGiftIdeas: Bool { !wishes.isEmpty || !released.isEmpty }

    /// The genres on the list, as the pills offer them: alphabetical.
    var genres: [BookGenre] {
        let held = Set(wishes.compactMap(\.genre) + awaited.compactMap(\.genre))
        return held.sorted { $0.label.localizedStandardCompare($1.label) == .orderedAscending }
    }

    /// The list narrowed to a format and a genre; nil keeps every one.
    func narrowed(format: BookFormat?, genre: BookGenre?) -> Wishlist {
        Wishlist(
            wishes: wishes.filter { (format == nil || $0.format == format) && (genre == nil || $0.genre == genre) },
            awaited: awaited.filter {
                (format == nil || $0.cover.format == format) && (genre == nil || $0.genre == genre)
            }
        )
    }
}

/// One cover of the wishlist, whichever way it came: a book wished for or an
/// edition awaited.
enum WishlistEntry: Identifiable, Hashable {
    case wish(Wish)
    case edition(AwaitedEdition)

    var id: String {
        switch self {
        case let .wish(wish): "wish-\(wish.id)"
        case let .edition(edition): "edition-\(edition.id)"
        }
    }

    var addedAt: Date? {
        switch self {
        case let .wish(wish): wish.wishedAt
        case let .edition(edition): edition.addedAt
        }
    }

    var format: ReleaseFormat {
        switch self {
        case let .wish(wish): wish.format == .audiobook ? .audiobook : .book
        case let .edition(edition): edition.format
        }
    }
}

extension AwaitedEdition {
    /// When it came onto the list, as "Livres" files it: the day it was
    /// awaited.
    var addedAt: Date? { awaitedAt }

    /// Its genre, the source book's or its description's: what the pills
    /// narrow the list by.
    var genre: BookGenre? { release.genre }
}

import Foundation

/// A book of a list to share, as its thumbnail and its poster draw it.
struct SharedBook: Codable, Hashable, Sendable {
    let title: String
    var coverURL: URL?
    var rating: Double?
}

/// A list the reader may send a friend, as the server sums it up: how many
/// books it holds and the nine its image draws at most, those with a cover
/// first. Never empty, and never a book marked "do not share".
struct ShareListSummary: Codable, Hashable, Sendable, Identifiable {
    let list: ShareList
    let count: Int
    let books: [SharedBook]

    var id: ShareList { list }
    var coverURLs: [URL] { books.compactMap(\.coverURL) }
}

extension ShareList {
    /// The list as the sheet names it.
    var title: String {
        switch self {
        case .wishlist: String(localized: "Idées cadeaux")
        case .loved: String(localized: "Coups de cœur")
        case .readLastYear: String(localized: "Lus ces 12 derniers mois")
        }
    }

    /// The list as its thumbnail names it, on a cover's width.
    var caption: String {
        switch self {
        case .wishlist, .loved: title
        case .readLastYear: String(localized: "En 12 mois")
        }
    }

    var symbol: String {
        switch self {
        case .wishlist: "gift.fill"
        case .loved: "heart.fill"
        case .readLastYear: "checkmark.circle.fill"
        }
    }

    /// What the sheet says when the list holds nothing to send.
    var emptyTitle: String {
        switch self {
        case .wishlist: String(localized: "Aucune idée cadeau")
        case .loved: String(localized: "Aucun coup de cœur")
        case .readLastYear: String(localized: "Aucun livre lu depuis un an")
        }
    }
}

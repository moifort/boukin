import Foundation

/// Where the book is sold in the format the reader does not hold: the
/// recording of a book on Audible, the printed book of a recording on Amazon.
struct OtherEdition: Equatable, Sendable {
    enum Store: Sendable { case audible, amazon }

    let store: Store
    let url: URL
    /// The reader holds a book in that format already.
    var takesFormat = false

    /// What the answer depends on: asked again once the book reads otherwise.
    struct Subject: Equatable {
        let title: String
        let authors: [String]
        let format: BookFormat
        let language: BookLanguage?
        let volume: Int?

        init(_ book: Book) {
            title = book.title
            authors = book.authors
            format = book.format
            language = book.language
            volume = book.series?.volume
        }
    }

    /// The line under the book's own store, at the foot of its facts. A
    /// first-time bubble points at it on a book liked, for a reader who takes
    /// that format already.
    func factLink(isLiked: Bool) -> FactLink {
        switch store {
        case .audible:
            FactLink(
                id: "other-audible", title: "Voir sur Audible", logo: "audible-logo", url: url,
                tip: .likedBookInAudio, pointsTip: isLiked && takesFormat
            )
        case .amazon:
            FactLink(
                id: "other-amazon", title: "Voir sur Amazon", logo: "amazon-logo", url: url,
                tip: .likedAudioInPrint, pointsTip: isLiked && takesFormat
            )
        }
    }

    static let previewAudio = OtherEdition(
        store: .audible, url: URL(string: "https://www.audible.fr")!, takesFormat: true
    )
    static let previewPrint = OtherEdition(
        store: .amazon, url: URL(string: "https://www.amazon.fr")!, takesFormat: true
    )
}

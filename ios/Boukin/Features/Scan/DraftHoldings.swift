import Foundation

/// What the reader keeps already of a book a scan proposes: their copy, their
/// wish for it, the editions of it they await. The review draws a card for
/// each, which opens its page.
struct DraftHoldings: Equatable, Sendable {
    var ownedCopy: Book?
    var wanted: [WishlistEntry] = []
}

/// What saving a book the reader already keeps does with their copy.
enum OwnedCopyFate: Equatable {
    /// It joins the copy, which gains these media: paper or screen, one book.
    case joins([BookMedium])
    /// The very edition scanned again, the same ISBN: it joins the copy and
    /// adds nothing.
    case sameEdition
    /// It lands beside the copy, a second edition kept on purpose.
    case secondCopy

    /// As the server decides it: read rather than heard, in the same language
    /// and volume wherever both say, the book joins the copy when it brings a
    /// medium the copy lacks, or when it is the very edition, the same ISBN on
    /// both. Otherwise saving shelves a second copy.
    init(of draft: BookDraft, beside copy: Book) {
        let media = draft.media.filter { !copy.media.contains($0) }
        if draft.format == .audiobook || copy.format == .audiobook {
            self = .secondCopy
        } else if let language = draft.language, let held = copy.language, language != held {
            self = .secondCopy
        } else if let volume = draft.series?.volume, let held = copy.series?.volume, volume != held {
            self = .secondCopy
        } else if !media.isEmpty {
            self = .joins(media)
        } else if let isbn13 = draft.isbn13, isbn13 == copy.isbn13 {
            self = .sameEdition
        } else {
            self = .secondCopy
        }
    }

    /// Whether adding the book gives the reader something: a medium their
    /// copy lacks. "Ajouter" then keeps the lead.
    var bringsAMedium: Bool { if case .joins = self { true } else { false } }
}

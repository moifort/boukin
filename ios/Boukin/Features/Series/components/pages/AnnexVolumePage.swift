import SwiftUI

/// A volume of the saga filed at no number — a prequel, a novella, a
/// companion — that the reader does not hold, with what its cover in the saga
/// knows of it.
struct AnnexVolume: Identifiable, Hashable {
    let volume: Volume
    /// The title and cover of the edition opened.
    let title: String
    let coverURL: URL?
    let author: String
    /// The format a "+" takes it in: the saga's.
    let format: BookFormat
    /// The language of the edition opened, whose cover is picked.
    var language: BookLanguage? = nil
    /// The key of the author's page.
    var authorKey: String? = nil

    var id: String { volume.id }

    /// Drawn as a book to have is.
    var book: Book {
        var book = Book(id: "annex-\(id)", title: title, authors: [author], format: format, coverURL: coverURL, status: .toRead)
        book.language = language
        book.authorKeys = authorKey.map { [$0] }
        return book
    }
}

/// An annex volume opened from its cover, as a main volume opens its page:
/// drawn as every book the reader does not hold (`UnownedBookPage`), its kind
/// in the saga on the detail line, and "+ Ajouter" for the pile or the books
/// read. Pure and previewable.
struct AnnexVolumePage: View {
    let annex: AnnexVolume
    /// Pushed, Back closes it; in a sheet or a Duo's pane, its ✕.
    @Environment(\.detailClosing) private var closing
    @Environment(\.dismiss) private var dismiss
    /// "Couverture" in the "…": another cover for the volume, for every
    /// reader of its edition. Nil draws none.
    var onChooseCover: (() -> Void)? = nil
    /// The cover the reader picked here, drawn over the saga's.
    var drawnCover: URL? = nil
    /// The story told known here, and the refusals that shake the button.
    var known: WayKnown? = nil
    var refusals = 0
    var onKnow: (KnownAs) async -> Void = { _ in }
    /// Its capsule pressed: the story may be offered again.
    var onForgetKnown: () async -> Void = {}
    /// The pile or the books read, in the format of the menu's section; the
    /// last value says « Ne pas partager » was ticked.
    let onAdd: (ReadingStatus, BookFormat, _ hidden: Bool) async -> Void

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: annex.volume.publishedIn.map(String.init),
            isDescribing: false,
            store: nil,
            isAlerted: false,
            state: BookState(text: annex.volume.kind.label, tint: .gray),
            isOut: true,
            isAdded: false,
            showsClose: closing.showsCloseButton,
            onClose: { closing.close(dismiss) },
            additions: [.pile, .read],
            onAddInFormat: { addition, format, hidden in await onAdd(addition == .read ? .read : .toRead, format, hidden) },
            taken: known.map(TakenState.known),
            onUndo: onForgetKnown,
            onKnow: onKnow,
            refusals: refusals,
            onToggleBell: {},
            onChooseCover: onChooseCover
        )
    }

    private var shown: Book {
        var book = annex.book
        if let drawnCover { book.coverURL = drawnCover }
        return book
    }
}

#Preview {
    NavigationStack {
        AnnexVolumePage(
            annex: AnnexVolume(
                volume: Volume(number: nil, title: "Le Fils de l'aube", publishedIn: 2023, kind: .prequel),
                title: "Le Fils de l'aube",
                coverURL: nil,
                author: "Pierce Brown",
                format: .book
            )
        ) { _, _, _ in }
    }
}

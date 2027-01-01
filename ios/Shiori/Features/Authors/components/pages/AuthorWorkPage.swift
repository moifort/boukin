import SwiftUI

/// A book an author's page offers to discover, drawn as every book the reader
/// does not hold is (`UnownedBookPage`): the hero over the cover's colours,
/// the white button that orders it from its store, the "+" that puts it on the
/// pile, among the books read or on the wishlist. A recording is ordered from
/// Audible, and a work still to come is preordered, its day in the hero. Then
/// its summary, its saga and its facts. Its "…" picks another cover, for
/// every reader, and reports an error on the page.
/// Pure and previewable.
struct AuthorWorkPage: View {
    /// The work once described, as a book's page draws it.
    let shown: Book
    let store: UnownedBookStore?
    /// The day of a work announced or just out. Nil keeps its year alone.
    var releaseDate: String? = nil
    var isUpcoming = false
    let isDescribing: Bool
    var taken: TakenState? = nil
    var isWished = false
    var refusals = 0
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    var onClose: () -> Void = {}
    /// The pile, the books read or the wishlist, in the format of the
    /// menu's section: « Livre » or « Livre audio ».
    let onAdd: (UnownedBookAddition, BookFormat, _ hidden: Bool) async -> Void
    var onUndo: () async -> Void = {}
    /// The story known already, no book of it kept.
    var onKnow: (KnownAs) async -> Void = { _ in }
    let onToggleWish: () async -> Void
    /// The recording of a book in another language, awaited in the app's.
    var onAwait: (ReleaseFormat) async -> Void = { _ in }
    /// Its saga's volumes, this book in its place; empty draws no row.
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// The cover ringed in the saga's row.
    var sagaCurrentId = ""
    var onOpenSaga: () -> Void = {}
    var onOpenSagaVolume: (Book) -> Void = { _ in }
    var onOpenSagaLacking: (DiscoveredVolume) -> Void = { _ in }
    /// "Couverture" in the "…": another cover for the book, for every reader.
    var onChooseCover: (() -> Void)? = nil

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: releaseDate,
            isDescribing: isDescribing,
            store: store,
            isAlerted: false,
            state: state,
            isOut: !isUpcoming,
            isAdded: isAdded,
            sagaName: shown.series?.name,
            sagaVolumes: sagaVolumes,
            isCataloguingSaga: isCataloguingSaga,
            currentVolumeId: sagaCurrentId,
            showsClose: showsClose,
            onClose: onClose,
            additions: isUpcoming ? [.wishlist] : [.pile, .read],
            onAddInFormat: onAdd,
            isWished: isWished,
            onToggleWish: onToggleWish,
            taken: taken,
            onUndo: onUndo,
            onKnow: onKnow,
            refusals: refusals,
            onAwait: onAwait,
            onOpenSaga: onOpenSaga,
            onOpenVolume: onOpenSagaVolume,
            onOpenLacking: onOpenSagaLacking,
            onChooseCover: onChooseCover
        )
    }

    /// On the shelf from here: an edition awaited is on the wish list.
    private var isAdded: Bool {
        switch taken {
        case .toRead, .read: true
        default: false
        }
    }

    /// Where it went once the reader took it; nothing before.
    private var state: BookState? {
        switch taken {
        case .toRead: .addedToPile
        case .read: .addedAsRead
        default: nil
        }
    }
}

#Preview("Livre d'un auteur") {
    NavigationStack {
        AuthorWorkPage(
            shown: AuthorWork.preview.release(author: "Stuart Turton").book(id: "work"),
            store: UnownedBookStore(url: URL(string: "https://www.amazon.fr/dp/2355847844")!, seller: .amazon),
            isDescribing: false,
            showsClose: false,
            onAdd: { _, _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

#Preview("Enregistrement à venir") {
    let recording = AuthorWork.recordingPreview
    NavigationStack {
        AuthorWorkPage(
            shown: recording.release(author: "Dan Simmons").book(id: "work"),
            store: UnownedBookStore(url: URL(string: "https://www.audible.fr/pd/B0HNPC2DBH")!, seller: .audible),
            releaseDate: recording.date,
            isUpcoming: true,
            isDescribing: false,
            showsClose: false,
            onAdd: { _, _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

#Preview("Décrit à l'ouverture") {
    NavigationStack {
        AuthorWorkPage(
            shown: AuthorWork.preview.release(author: "Stuart Turton").book(id: "work"),
            store: nil,
            isDescribing: true,
            showsClose: false,
            onAdd: { _, _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

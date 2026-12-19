import SwiftUI

/// A book an author's page offers to discover, drawn as every book the reader
/// does not hold is (`UnownedBookPage`): the hero over the cover's colours,
/// the white button that orders it from its store, the "+" that puts it on the
/// pile, among the books read or on the wishlist. Then its summary, its saga
/// and its facts. Its "…" picks another cover, for every reader, and
/// reports an error on the page.
/// Pure and previewable.
struct AuthorWorkPage: View {
    /// The work once described, as a book's page draws it.
    let shown: Book
    let storeURL: URL?
    let isDescribing: Bool
    var taken: TakenState? = nil
    var isWished = false
    var refusals = 0
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    var onClose: () -> Void = {}
    /// The pile, the books read or the wishlist, in the format of the
    /// menu's section: « Livre » or « Livre audio ».
    let onAdd: (UnownedBookAddition, BookFormat) async -> Void
    var onUndo: () async -> Void = {}
    let onToggleWish: () async -> Void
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
            releaseDate: nil,
            isDescribing: isDescribing,
            store: storeURL.map { UnownedBookStore(url: $0, isAudible: false) },
            isAlerted: false,
            state: state,
            isOut: true,
            isAdded: taken != nil,
            sagaName: shown.series?.name,
            sagaVolumes: sagaVolumes,
            isCataloguingSaga: isCataloguingSaga,
            currentVolumeId: sagaCurrentId,
            showsClose: showsClose,
            onClose: onClose,
            additions: [.pile, .read],
            onAddInFormat: onAdd,
            isWished: isWished,
            onToggleWish: onToggleWish,
            taken: taken,
            onUndo: onUndo,
            refusals: refusals,
            onToggleBell: {},
            onOpenSaga: onOpenSaga,
            onOpenVolume: onOpenSagaVolume,
            onOpenLacking: onOpenSagaLacking,
            onChooseCover: onChooseCover
        )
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
            storeURL: URL(string: "https://www.amazon.fr/dp/2355847844"),
            isDescribing: false,
            showsClose: false,
            onAdd: { _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

#Preview("Décrit à l'ouverture") {
    NavigationStack {
        AuthorWorkPage(
            shown: AuthorWork.preview.release(author: "Stuart Turton").book(id: "work"),
            storeURL: nil,
            isDescribing: true,
            showsClose: false,
            onAdd: { _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

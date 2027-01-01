import SwiftUI

/// A recording a hearted narrator lent their voice to, opened from its card:
/// drawn as every book the reader does not hold (`UnownedBookPage`), who
/// reads it in the hero, and "+ Ajouter" with the card's own choices — the
/// pile, the books read, the wish list — its capsule saying what was made of
/// it, a second tap undoing it. Pure and previewable.
struct NarratedRecordingPage: View {
    let card: NewsCard
    let news: NarratorNews
    var isWished = false
    var wishes: NewsWishes = []
    /// Pushed, Back closes it; in a sheet or a Duo's pane, its ✕.
    @Environment(\.detailClosing) private var closing
    @Environment(\.dismiss) private var dismiss
    /// "Couverture" in the "…": another cover for the recording, for every
    /// reader. Nil draws none.
    var onChooseCover: (() -> Void)? = nil
    /// The cover the reader picked here, drawn over the card's.
    var drawnCover: URL? = nil
    let onAction: (NewsAction) async -> Void

    var body: some View {
        UnownedBookPage(
            book: book,
            releaseDate: news.date,
            isDescribing: false,
            store: news.storeURL.map { UnownedBookStore(url: $0, seller: .audible) },
            isAlerted: false,
            isOut: true,
            isAdded: false,
            showsClose: closing.showsCloseButton,
            onClose: { closing.close(dismiss) },
            additions: [.pile, .read],
            onAdd: { addition, hidden in
                await onAction(.add(card, addition == .read ? .read : .toRead, .audiobook, hidden: hidden))
            },
            // « Livre » and « Livre audio », as every "+ Ajouter".
            onAddInFormat: { addition, format, hidden in
                switch addition {
                case .pile: await onAction(.add(card, .toRead, format, hidden: hidden))
                case .read: await onAction(.add(card, .read, format, hidden: hidden))
                case .wishlist: await onAction(.wish(card, format == .audiobook ? .audiobook : .book))
                }
            },
            isWished: isWished,
            onToggleWish: {
                await onAction(isWished ? .unwish(card) : .wish(card, .audiobook))
            },
            taken: wishes.state(of: card, isWished: isWished),
            onUndo: { await onAction(.undo(card, isWished: isWished)) },
            onKnow: { await onAction(.known(card, $0)) },
            onChooseCover: onChooseCover
        )
    }

    /// The recording, its narrator named in the hero.
    private var book: Book {
        var book = news.cover
        book.narrators = [news.narrator]
        book.narratorKeys = [news.narratorKey]
        if let drawnCover { book.coverURL = drawnCover }
        return book
    }
}

#Preview {
    NavigationStack {
        NarratedRecordingPage(card: .released(.narrator(.preview, day: .now)), news: .preview) { _ in }
    }
}

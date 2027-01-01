import SwiftUI

/// A book wished for, drawn as a book to have is (`UnownedBookPage`): the
/// hero over the cover's colours, where it came from on the detail line (a
/// person who recommended it speaks under "Commentaires" instead), the
/// white button that orders it from its store and the "+" that puts it on
/// the pile or among the books read, and the "Envie" capsule beside it,
/// which asks before taking the book off the list. Then its summary, its saga and its facts. No bell: nothing is awaited. Pure and previewable.
struct WishPage: View {
    let wish: Wish
    /// The wish once described, as a book's page draws it.
    let shown: Book
    let store: UnownedBookStore?
    let isDescribing: Bool
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    var onClose: () -> Void = {}
    let onAdd: (ReadingStatus, _ hidden: Bool) async -> Void
    /// The story known already, no book of it kept: it leaves the list.
    var onKnow: (KnownAs) async -> Void = { _ in }
    let onRemove: () async -> Void
    /// Another cover picked for the book, for every reader.
    var onChooseCover: (() -> Void)? = nil
    /// Who recommended it, and what they said of it.
    var onEditRecommendation: (() -> Void)? = nil
    /// Its saga's volumes, this book in its place; empty draws no row.
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// The cover ringed in the saga's row.
    var sagaCurrentId = ""
    var onOpenSaga: () -> Void = {}
    var onOpenSagaVolume: (Book) -> Void = { _ in }
    var onOpenSagaLacking: (DiscoveredVolume) -> Void = { _ in }
    /// The avatar of the friend it was wished from.
    var recommenderAvatar: AccountAvatar? = nil
    /// The picture of the account whose screenshot it was scanned from.
    var recommenderPortrait: URL? = nil
    /// The page of that account, or of the friend it was wished from.
    var onOpenRecommender: ((Recommender) -> Void)? = nil

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: nil,
            isDescribing: isDescribing,
            store: store,
            isAlerted: false,
            state: wish.originLine.map { BookState(text: $0, tint: .gray) },
            isOut: true,
            isAdded: false,
            sagaName: shown.series?.name,
            sagaVolumes: sagaVolumes,
            isCataloguingSaga: isCataloguingSaga,
            currentVolumeId: sagaCurrentId,
            showsClose: showsClose,
            onClose: onClose,
            additions: [.pile, .read],
            onAdd: { addition, hidden in await onAdd(addition == .read ? .read : .toRead, hidden) },
            // The book is on the list: "+ Ajouter" says "Envie", and a tap
            // on it asks before taking it off. No "Retirer" beside it.
            isWished: true,
            onToggleWish: onRemove,
            onKnow: onKnow,
            onToggleBell: {},
            onOpenSaga: onOpenSaga,
            onOpenVolume: onOpenSagaVolume,
            onOpenLacking: onOpenSagaLacking,
            onChooseCover: onChooseCover,
            onEditRecommendation: onEditRecommendation,
            recommendedBy: wish.recommendedBy,
            recommendationComment: wish.recommendation?.comment,
            recommenderAvatar: recommenderAvatar,
            recommenderPortrait: recommenderPortrait,
            onOpenRecommender: wish.recommender.flatMap { recommender in
                onOpenRecommender.map { open in { open(recommender) } }
            }
        )
    }
}

#if DEBUG
#Preview {
    let wish = Wish.previews[0]
    NavigationStack {
        WishPage(
            wish: wish,
            shown: wish.release.book(id: wish.id),
            store: UnownedBookStore(url: URL(string: "https://www.amazon.fr/s?k=Piranesi")!, seller: .amazon),
            isDescribing: false,
            onAdd: { _, _ in },
            onRemove: {}
        )
    }
}
#endif

import SwiftUI

/// Everything an awaited edition's page can ask for.
enum AwaitedEditionAction {
    case close
    /// On the pile, filed in the saga of the reader's copy, or read already.
    case add(UnownedBookAddition, hidden: Bool)
    /// The capsule pressed again: off the shelf.
    case undoAdd
    /// Taken off the wish list from the "…" or the capsule, once confirmed: the page closes
    /// behind it.
    case stopAwaiting
    /// The story known already, no book of it kept: nothing is left to await,
    /// and the page closes.
    case known(KnownAs)
    /// The reader's copy, or another of their volumes, in the saga's row.
    case openVolume(Book)
    case openSaga
    /// A volume of the saga the reader lacks, in the saga's row.
    case openLacking(DiscoveredVolume)
    /// Another cover picked for it, for every reader.
    case chooseCover
    /// Who recommended it, and what they said of it.
    case editRecommendation
    /// The page of the friend it was awaited at, or of the account whose
    /// screenshot it was scanned from.
    case openRecommender(Recommender)
}

/// One awaited edition — a translation or a recording of a book the reader
/// holds — opened from "Nouveautés", Découvrir or the book's page, drawn as a
/// book to come is (`UnownedBookPage`): the reader's own book page, its day
/// pinned in the hero's corner, the saga of their copy under it, their copy
/// ringed — or, with no copy on their shelf, the saga named on the edition,
/// the edition ringed in its place. Only what is known is drawn. No bell and
/// no "+ Ajouter": an edition awaited is on the wish list already, as its
/// capsule says. The "…" puts it on the shelf once out,
/// and "Retirer de la liste", last in it and asked first as a book's
/// "Supprimer" is, takes it off, ending the wait with it. The Audible sync
/// brings a recording bought into the library by itself, which ends the wait
/// too.
struct AwaitedEditionPage: View {
    let edition: AwaitedEdition
    /// The edition once described, as a book's page draws it.
    let shown: Book
    /// Where it is ordered, as its description left it; nil draws no store.
    let store: UnownedBookStore?
    var storeAnswer: StoreAnswer = .answered
    let isDescribing: Bool
    var added = false
    /// What the "…" made of it, and the refusals that shake the capsule.
    var taken: TakenState? = nil
    var refusals = 0
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// The cover ringed in the saga's row: the reader's copy, or this edition.
    var sagaCurrentId: String? = nil
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    /// The avatar of the friend who recommended it.
    var recommenderAvatar: AccountAvatar? = nil
    /// The picture of the account that recommended it.
    var recommenderPortrait: URL? = nil
    let onAction: (AwaitedEditionAction) async -> Void

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: edition.date,
            isDescribing: isDescribing,
            store: store,
            isAlerted: true,
            state: state,
            stateTag: edition.state == .unannounced && !added ? String(localized: "Pas annoncé") : nil,
            isOut: edition.state == .available,
            isAdded: edition.isAddable ? added : nil,
            leadingTiles: originalTitleTile,
            sagaName: shown.series?.name,
            sagaVolumes: sagaVolumes,
            isCataloguingSaga: isCataloguingSaga,
            currentVolumeId: sagaCurrentId ?? edition.bookId,
            showsClose: showsClose,
            onClose: { act(.close) },
            additions: [.pile, .read],
            onAdd: { await onAction(.add($0, hidden: $1)) },
            taken: taken,
            onUndo: { await onAction(.undoAdd) },
            onKnow: { await onAction(.known($0)) },
            refusals: refusals,
            awaited: edition.format,
            storeAnswer: storeAnswer,
            onOpenSaga: { act(.openSaga) },
            onOpenVolume: { act(.openVolume($0)) },
            onOpenLacking: { act(.openLacking($0)) },
            onRemoveFromList: { await onAction(.stopAwaiting) },
            onChooseCover: { act(.chooseCover) },
            onEditRecommendation: { act(.editRecommendation) },
            recommendedBy: edition.recommendedBy,
            recommendationComment: edition.recommendation?.comment,
            recommenderAvatar: recommenderAvatar,
            recommenderPortrait: recommenderPortrait,
            onOpenRecommender: edition.recommender.map { recommender in { act(.openRecommender(recommender)) } }
        )
    }

    private func act(_ action: AwaitedEditionAction) {
        Task { await onAction(action) }
    }

    /// Said on the detail line only when the calendar leaf does not say it:
    /// once out, or announced with no date. Nothing announced is a tag.
    private var state: BookState? {
        switch taken {
        case .toRead: return .addedToPile
        case .read: return .addedAsRead
        default: break
        }
        if edition.state == .unannounced { return nil }
        if edition.state == .announced, let date = edition.date, ReleaseDateText.isUpcoming(date) { return nil }
        return BookState(text: edition.stateLine, tint: edition.stateTint ?? .gray)
    }

    /// Its title in its own language, heading the facts when the edition
    /// translates it.
    private var originalTitleTile: [FactTile] {
        guard edition.title != edition.originalTitle else { return [] }
        return [FactTile(id: "originalTitle", title: "Titre original", value: edition.originalTitle, isWide: true)]
    }
}

#Preview("Describing") {
    NavigationStack {
        AwaitedEditionPage(edition: .preview, shown: AwaitedEdition.preview.cover, store: nil, isDescribing: true) { _ in }
    }
}

#if DEBUG
#Preview("Recording out, not on Audible") {
    let edition = ShowcaseScreen.awaitedRecording(daysAway: -17, isSold: false)
    NavigationStack {
        AwaitedEditionPage(edition: edition, shown: edition.cover, store: nil, isDescribing: false) { _ in }
    }
}

#Preview("Recording to preorder") {
    let edition = ShowcaseScreen.awaitedRecording(daysAway: 80, isSold: true)
    NavigationStack {
        AwaitedEditionPage(edition: edition, shown: edition.cover, store: edition.release.store, isDescribing: false) { _ in }
    }
}
#endif

#Preview("Awaited at a friend's") {
    NavigationStack {
        AwaitedEditionPage(
            edition: .previewFromFriend,
            shown: AwaitedEdition.previewFromFriend.cover,
            store: AwaitedEdition.previewFromFriend.release.store,
            isDescribing: false
        ) { _ in }
    }
}

#Preview("Recommended") {
    let edition = {
        var edition = AwaitedEdition.preview
        edition.recommendedBy = "Camille"
        edition.recommendation = BookRecommendation(recommenderName: "Camille", comment: "Lis-le cet été, d'une traite.")
        return edition
    }()
    NavigationStack {
        AwaitedEditionPage(edition: edition, shown: edition.cover, store: nil, isDescribing: false) { _ in }
    }
}

#Preview("Described") {
    NavigationStack {
        AwaitedEditionPage(
            edition: .preview,
            shown: AwaitedEdition.preview.release.describedForPreview.book(id: "awaited-preview"),
            store: AwaitedEdition.preview.release.store,
            isDescribing: false
        ) { _ in }
    }
}

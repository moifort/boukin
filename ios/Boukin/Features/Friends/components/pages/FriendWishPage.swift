import SwiftUI

/// A book on a friend's wishlist, drawn as every book the reader does not hold
/// is (`UnownedBookPage`): the hero over the cover's colours, whose list it is
/// on along the detail line, the white button that orders it from its store,
/// the "+" that puts it on the pile or among the books read, and "Envie",
/// which wishes for it on the reader's own list. Then its summary, its saga
/// and its facts. Whose list it is on sits in the bar, as on every page of a
/// friend's book. Its "…" picks another cover, for every reader; no bell, no
/// "Retirer": the friend's list is theirs.
/// Pure and previewable.
struct FriendWishPage: View {
    let wish: Wish
    let friendName: String
    let friendAvatar: AccountAvatar
    /// The wish once described, as a book's page draws it.
    let shown: Book
    let store: UnownedBookStore?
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
    /// The friend's own page, from their avatar and name in the bar.
    var onOpenFriend: (() -> Void)? = nil
    /// "Couverture" in the "…": another cover for the book, for every reader.
    var onChooseCover: (() -> Void)? = nil

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: nil,
            isDescribing: isDescribing,
            store: store,
            isAlerted: false,
            state: state,
            isOut: true,
            isAdded: isAdded,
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
            onKnow: onKnow,
            refusals: refusals,
            onAwait: onAwait,
            onToggleBell: {},
            onOpenSaga: onOpenSaga,
            onOpenVolume: onOpenSagaVolume,
            onOpenLacking: onOpenSagaLacking,
            onChooseCover: onChooseCover
        )
        // Drawn below instead, left of the friend's name; an iPad's menu keeps it.
        .transformEnvironment(\.putAwayPage) { if !PutAwayToolbarItem.isInMenu { $0 = nil } }
        // Whose list it is, in the bar, as a friend's book page says whose book it is.
        .toolbar {
            PutAwayToolbarItem(standsApart: true)
            ToolbarItem(placement: .topBarTrailing) {
                FriendToolbarTag(name: friendName, avatar: friendAvatar, onOpen: onOpenFriend)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(Text("Chez \(friendName)"))
                    .accessibilityIdentifier("friend-book-owner")
            }
        }
    }

    /// On the shelf from here: an edition awaited is on the wish list.
    private var isAdded: Bool {
        switch taken {
        case .toRead, .read: true
        default: false
        }
    }

    /// Whose list it is on, until the reader takes it: then where it went.
    private var state: BookState {
        switch taken {
        case .toRead: .addedToPile
        case .read: .addedAsRead
        default: BookState(text: String(localized: "Liste d'envies de \(friendName)"), tint: .gray)
        }
    }
}

#Preview("Envie d'un ami") {
    NavigationStack {
        FriendWishPage(
            wish: Wish.previews[0],
            friendName: "Camille",
            friendAvatar: .initials,
            shown: Wish.previews[0].release.book(id: "wish-\(Wish.previews[0].id)"),
            store: nil,
            isDescribing: false,
            showsClose: false,
            onAdd: { _, _, _ in },
            onToggleWish: {}
        )
    }
    .environment(\.colorScheme, .dark)
}

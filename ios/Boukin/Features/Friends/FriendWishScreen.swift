import SwiftUI

/// A book on a friend's wishlist, connected: opened from their « Liste
/// d'envies ». Describes it as it opens; what the reader makes of it stays on
/// the page, which can take it back.
struct FriendWishScreen: View {
    private let coverClient: ReleaseCoverClient
    private let friendAvatar: AccountAvatar
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var openedFromSaga: ReleaseSagaDestination?
    @State private var openFriend: FriendPageDestination?
    private let friendId: String
    @State private var viewModel: FriendWishViewModel
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    init(
        wish: Wish,
        friendId: String,
        friendName: String,
        friendAvatar: AccountAvatar,
        client: DiscoverClient = .live,
        coverClient: ReleaseCoverClient = .live
    ) {
        self.coverClient = coverClient
        self.friendAvatar = friendAvatar
        self.friendId = friendId
        _viewModel = State(initialValue: FriendWishViewModel(
            wish: wish, friendId: friendId, friendName: friendName, client: client
        ))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        coverClient = page.coverClient
        friendAvatar = page.friendAvatar
        friendId = page.friendId
        _viewModel = State(initialValue: page.viewModel)
    }

    var body: some View {
        FriendWishPage(
            wish: viewModel.wish,
            friendName: viewModel.friendName,
            friendAvatar: friendAvatar,
            shown: viewModel.shown,
            store: viewModel.store,
            isDescribing: viewModel.isDescribing,
            taken: viewModel.taken,
            isWished: viewModel.isWished,
            refusals: viewModel.refusals,
            showsClose: closing.showsCloseButton,
            onClose: dismiss,
            onAdd: { await viewModel.add($0, $1, hidden: $2) },
            onUndo: viewModel.undoAdd,
            onKnow: viewModel.know,
            onToggleWish: viewModel.toggleWish,
            onAwait: viewModel.awaitEdition,
            sagaVolumes: viewModel.saga.volumes(drawing: viewModel.shown),
            isCataloguingSaga: viewModel.saga.isCataloguing,
            sagaCurrentId: viewModel.saga.currentId,
            onOpenSaga: { openedFromSaga = viewModel.saga.destination.map { .saga($0) } },
            onOpenSagaVolume: { openedFromSaga = .volume($0) },
            onOpenSagaLacking: { openedFromSaga = .lacking($0) },
            onOpenFriend: {
                openFriend = FriendPageDestination(friendId: friendId, name: viewModel.friendName, avatar: friendAvatar)
            },
            onChooseCover: { choosesCover = true }
        )
        .putsAway("friend-wish-\(friendId)-\(viewModel.wish.id)", cover: viewModel.shown) { Self(asItStands: self) }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
        .pushesDetail(item: $openFriend) { friend in
            FriendScreen(friendId: friend.friendId, name: friend.name, avatar: friend.avatar)
        }
        .task { await viewModel.describe() }
        .task(id: viewModel.namedSeriesId) { await viewModel.loadSaga() }
        .reloadsOnWideChange { await viewModel.saga.refresh() }
        .releaseSagaDestinations($openedFromSaga, saga: viewModel.saga)
        .releaseCoverPicker(
            isPresented: $choosesCover,
            book: viewModel.shown,
            releaseKey: viewModel.releaseKey,
            client: coverClient,
            onChosen: viewModel.drawCover
        )
        .alert(
            "Action impossible",
            isPresented: .init(get: { viewModel.actionError != nil }, set: { if !$0 { viewModel.actionError = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.actionError = nil }
        } message: {
            Text(viewModel.actionError ?? "")
        }
    }
}

#Preview("Smoke") {
    NavigationStack {
        FriendWishScreen(
            wish: Wish.previews[0], friendId: "camille", friendName: "Camille",
            friendAvatar: .initials, client: .preview, coverClient: .preview
        )
    }
}

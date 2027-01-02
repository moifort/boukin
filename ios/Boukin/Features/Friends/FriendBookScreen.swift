import SwiftUI

/// A friend's book, connected: loads it, what Audible sells and what may be
/// awaited of it, takes it onto the reader's shelf from the hero's first
/// button, pushes its saga, and hands the rest to `FriendBookPage`.
///
/// Pushed, as a book opens from the reader's own library: a back button, and
/// a close button only where it roots a sheet or fills a detail column.
struct FriendBookScreen: View {
    let friendName: String
    /// Called once the book is on the reader's shelf, so the screen that
    /// opened this one can say "Ajouté" without asking again.
    var onAdded: () -> Void = {}
    /// Opened from the friend's recommendation: their words lead the comments.
    var isRecommended = false

    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    @State private var viewModel: FriendBookViewModel
    @State private var showsSaga = false
    @State private var choosesCover = false
    /// The cover picked here, drawn over the friend's.
    @State private var drawnCover: URL?
    @State private var openAwaited: AwaitedEdition?
    @State private var openAuthor: AuthorDestination?
    @State private var openNarrator: NarratorDestination?
    @State private var openVolume: Book?
    @State private var openLacking: FriendLackingVolume?
    @State private var openFriend: FriendPageDestination?

    init(
        friendId: String,
        bookId: String,
        friendName: String,
        onAdded: @escaping () -> Void = {},
        isRecommended: Bool = false,
        seed: Book? = nil,
        client: FriendsClient = .live
    ) {
        self.friendName = friendName
        self.onAdded = onAdded
        self.isRecommended = isRecommended
        _viewModel = State(initialValue: FriendBookViewModel(friendId: friendId, bookId: bookId, seed: seed, client: client))
    }

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private init(asItStands page: Self) {
        friendName = page.friendName
        onAdded = page.onAdded
        isRecommended = page.isRecommended
        _viewModel = State(initialValue: page.viewModel)
        _drawnCover = State(initialValue: page.drawnCover)
    }

    /// The friend's book under the cover picked here.
    private var shown: Book? {
        var book = viewModel.entry?.book
        if let drawnCover { book?.coverURL = drawnCover }
        return book
    }

    var body: some View {
        // A ZStack: a Group would run the loads again once the page replaced the spinner.
        ZStack {
            if viewModel.isLoading && viewModel.entry == nil {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let entry = viewModel.entry {
                FriendBookPage(
                    entry: entry,
                    friendId: viewModel.friendId,
                    friendName: friendName,
                    added: viewModel.added,
                    awaited: viewModel.offer.awaited,
                    formats: entry.book.format.takenAs(audio: viewModel.audio),
                    awaitable: viewModel.offer.awaitable,
                    awaitFormats: viewModel.offer.formats,
                    wished: viewModel.wished,
                    known: viewModel.known,
                    isRecommended: isRecommended,
                    opinions: viewModel.opinions,
                    sagaVolumes: viewModel.sagaVolumes,
                    isCompleting: viewModel.isPartial,
                    drawnCover: drawnCover
                ) { action in
                    switch action {
                    case .openSeries: showsSaga = true
                    case let .openAuthor(author): openAuthor = author
                    case let .openNarrator(narrator): openNarrator = narrator
                    case let .openAwaited(edition): openAwaited = edition
                    case let .stopAwaiting(edition): await viewModel.stopAwaiting(edition)
                    case let .add(status, format, hidden):
                        if await viewModel.add(status, as: format, hidden: hidden) { onAdded() }
                    case let .awaitEdition(format): viewModel.awaitEdition(format)
                    case let .wish(format): await viewModel.wish(format)
                    case let .known(known): await viewModel.know(known)
                    case let .openVolume(volume): openVolume = volume
                    case let .openLacking(volume): openLacking = viewModel.destination(ofLacking: volume)
                    case .chooseCover: choosesCover = true
                    case .openFriend:
                        openFriend = FriendPageDestination(
                            friendId: viewModel.friendId, name: friendName, avatar: entry.ownerAvatar
                        )
                    case let .openCommenter(opinion):
                        openFriend = FriendPageDestination(
                            friendId: opinion.friendId, name: opinion.friendName, avatar: opinion.avatar
                        )
                    }
                }
            } else if let errorMessage = viewModel.errorMessage {
                EmptyState.failure("Livre indisponible", message: errorMessage) { await viewModel.load() }
            } else {
                EmptyState(
                    systemImage: "book.closed",
                    title: "Livre introuvable",
                    message: "Ce livre n'est plus partagé."
                )
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .putsAway("friend-\(viewModel.friendId)-\(viewModel.bookId)", cover: shown) { Self(asItStands: self) }
        .editionCoverPicker(
            isPresented: $choosesCover,
            book: viewModel.entry?.book ?? Book(id: "", title: "", authors: [], status: .toRead),
            onChosen: { url in withAnimation(.smooth) { drawnCover = url } }
        )
        .task { await viewModel.load() }
        // Not over a row's worth: whether the reader holds the book is unknown.
        .discoveryTips(viewModel.isPartial ? [] : [.awaitAudioToAdd, .reportError])
        .task { await viewModel.loadAudio() }
        .task { await viewModel.loadOffer() }
        .task { await viewModel.loadOpinions() }
        // Once the book names its saga, the seed's or the server's.
        .task(id: viewModel.entry?.book.series?.id) { await viewModel.loadSagaVolumes() }
        .reloadsOnWideChange {
            await viewModel.load()
            await viewModel.loadAudio()
            await viewModel.loadOffer()
            await viewModel.loadSagaVolumes()
        }
        // Offered as Découvrir offers a friend's loved author: the reader may
        // hold nothing of theirs, and the page then lists it all to add.
        .pushesDetail(item: $openAuthor) { author in
            AuthorScreen(key: author.key, name: author.name, isOffered: true)
        }
        .pushesDetail(item: $openNarrator) { narrator in
            NarratorScreen(key: narrator.key, name: narrator.name)
        }
        .pushesDetail(item: $openVolume) { volume in
            FriendBookScreen(
                friendId: viewModel.friendId,
                bookId: volume.id,
                friendName: friendName,
                seed: volume
            )
        }
        // Added from its page, it opens as the reader's own from then on.
        .pushesDetail(item: $openLacking, onClose: { _ in Task { await viewModel.loadSagaVolumes() } }) { lacking in
            switch lacking {
            case let .mine(book): BookScreen(book: book)
            case let .unowned(volume): AnnouncedVolumeScreen(saga: volume.saga, volume: volume.volume)
            }
        }
        .pushesDetail(item: $openFriend) { friend in
            FriendScreen(friendId: friend.friendId, name: friend.name, avatar: friend.avatar)
        }
        .pushesDetail(item: $openAwaited) { edition in
            AwaitedEditionScreen(edition: edition) {
                Task { await viewModel.stopAwaiting(edition) }
            }
        }
        .navigationDestination(isPresented: $showsSaga) {
            if let series = viewModel.entry?.book.series {
                SeriesScreen(
                    seriesId: series.id,
                    friend: SeriesFriend(id: viewModel.friendId, name: friendName),
                    opening: viewModel.entry.flatMap { SeriesOpening(of: $0.book) }
                )
                .closesAsPushed()
            }
        }
        .toolbar {
            if closing.showsCloseButton {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) { dismiss() }
                }
            }
        }
        .alert(
            "Ajout impossible",
            isPresented: .init(
                get: { viewModel.addFailed != nil },
                set: { if !$0 { viewModel.addFailed = nil } }
            )
        ) {
            Button("OK", role: .cancel) { viewModel.addFailed = nil }
        } message: {
            Text(viewModel.addFailed ?? "")
        }
    }
}

#Preview {
    NavigationStack {
        FriendBookScreen(friendId: "camille", bookId: "preview", friendName: "Camille", client: .preview)
    }
}

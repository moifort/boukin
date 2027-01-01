import SwiftUI

/// The Découvrir tab, connected: owns the ViewModel, its loads, and what a
/// tap opens. Draws `NewsPage`.
///
/// What opens is what the app already has: a friend's book on its read-only
/// page, an author's page, a narrator's page.
struct NewsScreen: View {
    @State private var viewModel: NewsViewModel
    @State private var detail: NewsDetail?
    /// A friend's pill: the Amis tab, narrowed to that friend.
    private let onShowFriend: (String) -> Void

    init(client: NewsClient = .live, onShowFriend: @escaping (String) -> Void = { _ in }) {
        _viewModel = State(initialValue: NewsViewModel(client: client))
        self.onShowFriend = onShowFriend
    }

    @Environment(BookPageDesk.self) private var pages: BookPageDesk?

    var body: some View {
        DetailSplit(item: $detail, onClose: leaveRecording) {
            NewsPage(
                agenda: viewModel.agenda(),
                wished: viewModel.wished,
                missingFavorites: viewModel.missingFavorites,
                hearted: viewModel.hearted,
                isLoading: viewModel.isLoading,
                errorMessage: viewModel.errorMessage,
                onAction: handle
            )
            .pushesPlayerBook()
            // Left for another tab or a page pushed over it: the books taken
            // leave while out of sight.
            .onDisappear { viewModel.leaveTaken(but: isRecordingOpen) }
        } detail: { detail in
            detailContent(detail)
        }
        .task { await viewModel.loadOnAppear(but: isRecordingOpen) }
        .reloadsOnDataChange { await viewModel.load() }
        .reloadsOnNotice(.shioriAwaitedEditionsDidChange) { await viewModel.load() }
    }

    /// The recording's page acts through this screen's model, put away too.
    private func isRecordingOpen(_ key: String) -> Bool {
        if case let .recording(card, _) = detail, card.key == key { return true }
        return pages?.holds("page-recording-\(key)") == true
    }

    /// Back from a recording's page: the choice made of it stands, and its
    /// card goes — unless the page was only put away.
    private func leaveRecording(_ closed: NewsDetail) {
        guard case let .recording(card, _) = closed, viewModel.wished.isTakenHere(card),
              !isRecordingOpen(card.key) else { return }
        viewModel.setHidden(true, card)
    }

    @ViewBuilder
    private func detailContent(_ detail: NewsDetail) -> some View {
        switch detail {
        case let .friendBook(event):
            FriendBookScreen(
                friendId: event.friendId, bookId: event.bookId, friendName: event.friendName,
                isRecommended: event.kind == .recommended
            )
        case let .author(author):
            // Hearted from Découvrir, they may have no book in the library.
            AuthorScreen(key: author.key, name: author.name, isOffered: true)
        case let .narrator(narrator):
            NarratorScreen(key: narrator.key, name: narrator.name)
        case let .library(destination):
            LibraryDestinationScreen(destination: destination)
        case let .release(release):
            UpcomingReleaseScreen(release: release)
        case let .suggestion(suggestion):
            SuggestionScreen(suggestion: suggestion, onTurnedDown: { viewModel.setHidden($0, .suggestion(suggestion)) })
        case let .award(winner):
            AwardWinnerScreen(winner: winner, onTurnedDown: { viewModel.setHidden($0, .award(winner)) })
        case let .acclaimed(book):
            AuthorWorkScreen(
                work: book.work, item: .acclaimedBook(key: book.key, format: book.format),
                author: book.authors.first ?? "", origin: .discover, wishOrigin: .discovery
            )
        case let .recording(card, news):
            NarratedRecordingScreen(
                card: card,
                news: news,
                wishes: { viewModel.wished },
                onAction: handle
            )
        }
    }

    private func handle(_ action: NewsAction) async {
        switch action {
        case let .open(card): openCard(card)
        case let .wish(card, format): await viewModel.wish(card, as: format)
        case let .unwish(card): await viewModel.unwish(card)
        case let .dismiss(card): await viewModel.dismiss(card)
        case let .reconsider(card): await viewModel.reconsider(card)
        // The one whose own page opened from it still says and undoes the
        // choice: it goes on the way back (`leaveRecording`).
        case let .hide(card): if !isRecordingOpen(card.key) { viewModel.setHidden(true, card) }
        case let .undo(card, isWished): await viewModel.undo(card, isWished: isWished)
        case let .add(card, status, format, hidden): await viewModel.add(card, status, as: format, hidden: hidden)
        case let .awaitEdition(card, format): await viewModel.awaitEdition(card, format)
        case let .known(card, known): await viewModel.know(card, known)
        case let .openLibrary(destination): open(.library(destination))
        case let .openPerson(.friend(friendId)): onShowFriend(friendId)
        case let .openPerson(.author(author)): open(.author(author))
        case let .openPerson(.narrator(narrator)): open(.narrator(narrator))
        case let .heart(person, isHearted): await viewModel.heart(person, isHearted)
        case .refresh: await viewModel.load()
        }
    }

    /// A card's book on the page the rest of the app opens it on: a friend's
    /// on its read-only page, a release on the volume, edition, author or
    /// narrator it came from, a narrator's recording, a discovery or a prize
    /// on its own. Pushed in
    /// the frame of the tap: a release looks itself up behind its loader.
    private func openCard(_ card: NewsCard) {
        switch card {
        case let .friend(move): open(.friendBook(move.lead))
        case let .released(.release(release, _)), let .upcoming(release):
            open(.release(release))
        // The recording itself; its narrator pill opens the narrator.
        case let .released(.narrator(news, _)): open(.recording(card, news))
        case let .suggestion(suggestion): open(.suggestion(suggestion))
        case let .award(winner): open(.award(winner))
        case let .acclaimed(book): open(.acclaimed(book))
        }
    }

    private func open(_ target: NewsDetail) {
        detail = target
    }
}

private enum NewsDetail: Identifiable {
    case friendBook(FeedEvent)
    case author(AuthorDestination)
    case narrator(NarratorDestination)
    case library(LibraryDestination)
    case release(UpcomingRelease)
    case suggestion(Suggestion)
    case award(AwardWinner)
    /// A book of « Populaires », on the page a book offered to discover opens on.
    case acclaimed(AcclaimedBook)
    /// A narrator's recording, out lately.
    case recording(NewsCard, NarratorNews)

    var id: String {
        switch self {
        case let .library(destination): "library-\(destination.id)"
        case let .release(release): "release-\(release.id)"
        case let .friendBook(event): "friend-book-\(event.id)"
        case let .author(author): "author-\(author.id)"
        case let .narrator(narrator): "narrator-\(narrator.id)"
        case let .suggestion(suggestion): "suggestion-\(suggestion.id)"
        case let .award(winner): "award-\(winner.id)"
        case let .acclaimed(book): "acclaimed-\(book.id)"
        case let .recording(_, news): "recording-\(news.id)"
        }
    }
}

#Preview("Smoke") {
    NewsScreen(client: .preview)
}

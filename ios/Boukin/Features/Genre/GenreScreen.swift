import SwiftUI

/// A genre's page, connected: opened from a genre to explore of « Genres lus ».
struct GenreScreen: View {
    @State private var viewModel: GenreViewModel
    @State private var destination: Destination?
    @State private var quick: BookQuickRequest?

    init(genre: BookGenre, client: GenreClient = .live, cards: NewsClient = .live) {
        _viewModel = State(initialValue: GenreViewModel(genre: genre, client: client, cards: cards))
    }

    private enum Destination: Identifiable {
        case library(LibraryDestination)
        case pile(BookGenre)
        case winner(AwardWinner)
        case popular(AcclaimedBook)

        var id: String {
            switch self {
            case let .library(destination): "library-\(destination.id)"
            case let .pile(genre): "pile-\(genre.rawValue)"
            case let .winner(winner): "winner-\(winner.id)"
            case let .popular(book): "popular-\(book.id)"
            }
        }
    }

    var body: some View {
        GenrePage(
            genre: viewModel.genre,
            content: viewModel.shown,
            wished: viewModel.cards.wished,
            isLoading: viewModel.isLoading,
            errorMessage: viewModel.errorMessage,
            onAction: handle
        )
        .scrollAwayBar(viewModel.genre.label)
        .pushesDetail(item: $destination) { opened(by: $0) }
        .performsBookQuickActions($quick, client: .live) { destination = .library($0) }
        .task { if viewModel.content.offers == nil { await viewModel.load() } }
        .reloadsOnDataChange { await viewModel.load() }
        // The books taken leave while out of sight, as Découvrir's do.
        .onDisappear { viewModel.cards.leaveTaken { _ in false } }
    }

    @ViewBuilder
    private func opened(by destination: Destination) -> some View {
        switch destination {
        case let .library(destination):
            LibraryDestinationScreen(destination: destination)
        case let .pile(genre):
            PileBooksScreen(view: ShelvesView(genre: genre))
        case let .winner(winner):
            AwardWinnerScreen(winner: winner, onTurnedDown: { viewModel.cards.setHidden($0, .award(winner)) })
        case let .popular(book):
            AuthorWorkScreen(
                work: book.work, item: .acclaimedBook(key: book.key, format: book.format),
                author: book.authors.first ?? "", origin: .discover, wishOrigin: .discovery
            )
        }
    }

    private func handle(_ action: GenreAction) async {
        switch action {
        case let .openBook(book): destination = .library(.book(book))
        case let .menu(book, action): quick = BookQuickRequest(book: book, action: action)
        case .openPile: destination = .pile(viewModel.genre)
        case let .openWinner(winner): destination = .winner(winner)
        case let .popular(action): await handle(action)
        case .refresh: await viewModel.load()
        }
    }

    /// What a popular book's card asks, answered as Découvrir does.
    private func handle(_ action: NewsAction) async {
        let cards = viewModel.cards
        switch action {
        case let .open(card):
            if case let .acclaimed(book) = card { destination = .popular(book) }
        case let .add(card, status, format, hidden): await cards.add(card, status, as: format, hidden: hidden)
        case let .awaitEdition(card, format): await cards.awaitEdition(card, format)
        case let .known(card, known): await cards.know(card, known)
        case let .wish(card, format): await cards.wish(card, as: format)
        case let .unwish(card): await cards.unwish(card)
        case let .undo(card, isWished): await cards.undo(card, isWished: isWished)
        case let .dismiss(card): await cards.dismiss(card)
        case let .reconsider(card): await cards.reconsider(card)
        case let .hide(card): cards.setHidden(true, card)
        // Découvrir's own: no popular book's card asks for them.
        case .openLibrary, .openPerson, .heart, .refresh: break
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack { GenreScreen(genre: .scienceFiction, client: .preview, cards: .preview) }
}
#endif

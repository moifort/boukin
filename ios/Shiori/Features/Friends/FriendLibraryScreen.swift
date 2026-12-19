import SwiftUI

/// A friend's "Livres", connected: the reader's own "Livres" — the mosaic cut
/// into months, the status menu, the format pills — over the friend's books.
/// A cover opens the friend's read-only page; the long press puts the book on
/// the reader's pile, or leads to its series or its author.
struct FriendLibraryScreen: View {
    let friendId: String
    let friendName: String
    let client: FriendsClient
    /// Opened from the friend's « Pile à lire » row.
    var opensPile = false

    @State private var model: FriendShelfListModel<FriendBook>
    @State private var status: ReadingStatus?
    /// Opened from the hearts' rail: the books they love, until a status is chosen.
    @State private var loved: Bool
    @State private var format: BookFormat?
    /// The formats the friend holds, kept from the first page shown without a
    /// format chosen, and grown as more pages come: the pills.
    @State private var formats: [BookFormat] = []
    @State private var openBook: FriendBook?
    @State private var openSeries: SeriesDestinationID?
    @State private var openAuthor: AuthorDestination?

    /// - Parameter filter: what the view opens on, as a rail of the Amis tab
    ///   asks for the books in progress, the hearted ones, the read ones or
    ///   the pile; `.all` for every one.
    init(
        friendId: String, friendName: String, filter: FriendShelfFilter = .all, opensPile: Bool = false,
        client: FriendsClient = .live
    ) {
        let status: ReadingStatus? = if case let .status(status) = filter { status } else { nil }
        let loved = filter == .loved
        self.friendId = friendId
        self.opensPile = opensPile
        self.friendName = friendName
        self.client = client
        _status = State(initialValue: status)
        _loved = State(initialValue: loved)
        // The view opens on its status and every format: that query's last
        // first page is read now, so the first frame carries it.
        _model = State(initialValue: FriendShelfListModel(
            ownedFlag: \.inLibrary,
            snapshot: "friend-books-\(friendId)",
            query: Self.query(status: status, loved: loved, format: nil)
        ))
    }

    var body: some View {
        let ownedIds = Set(model.rows.lazy.compactMap { $0.inLibrary ? $0.id : nil })
        BookMosaicPage(
            // Few favourites: by year, as the reader's own "Coups de cœur".
            sections: model.loadedQuery != query ? []
                : loved ? ListSection.byYear(books, on: \.shelvedAt)
                : ListSection.byMonth(books, on: \.shelvedAt),
            ownedByReader: { ownedIds.contains($0.id) },
            formats: formats,
            selectedFormat: format,
            selectedStatus: status,
            isLoading: model.loadedQuery != query && model.errorMessage == nil,
            errorMessage: model.loadedQuery != query || model.rows.isEmpty ? model.errorMessage : nil,
            hasMore: model.hasMore,
            loadMoreFailed: model.loadMoreFailed,
            onAction: handle
        )
        // A status chosen draws its own empty state; a library with no book
        // at all says so here, as the friend's "Séries" does.
        .overlay {
            if sharesNothing {
                EmptyState(
                    systemImage: "book.pages",
                    title: "Aucun livre",
                    message: "Aucun livre n'a été ajouté à cette bibliothèque."
                )
                .transition(.opacity)
            }
        }
        .animation(.smooth, value: sharesNothing)
        // Opened from the « Pile à lire » row: the list it belongs to, under
        // the title, as the reader's own pile and wishlist « Livres » say it.
        .scrollAwayBar(
            BookShelf.all.title,
            subtitle: loved ? String(localized: "Coups de cœur")
                : opensPile && status == .toRead ? String(localized: "Pile à lire") : nil
        )
        // Run again on the way back from a book: the pages loaded stay.
        .task(id: query) {
            await model.loadOnAppear(query: query, fetch: fetch)
            noteFormats()
        }
        // Pushed, as a book opens from the reader's own library.
        .pushesDetail(item: $openBook) { book in
            FriendBookScreen(
                friendId: friendId,
                bookId: book.id,
                friendName: friendName,
                onAdded: { model.markOwned(book.id) },
                seed: book.book
            )
        }
        // The saga as a friend's saga opens: where the friend stands on it.
        .pushesDetail(item: $openSeries) { series in
            SeriesScreen(seriesId: series.id, friend: SeriesFriend(id: friendId, name: friendName))
        }
        .pushesDetail(item: $openAuthor) { AuthorScreen(key: $0.key, name: $0.name) }
        .alert(
            "Ajout impossible",
            isPresented: .init(get: { model.addFailed != nil }, set: { if !$0 { model.addFailed = nil } })
        ) {
            Button("OK", role: .cancel) { model.addFailed = nil }
        } message: {
            Text(model.addFailed ?? "")
        }
    }

    private var books: [Book] { model.rows.map(\.book) }

    /// The whole library loaded, unfiltered, and empty.
    private var sharesNothing: Bool {
        status == nil && !loved && format == nil && model.loadedQuery == query
            && model.rows.isEmpty && model.errorMessage == nil
    }

    private func handle(_ action: BookShelfAction) {
        switch action {
        case let .openBook(book): openBook = model.rows.first { $0.id == book.id }
        case let .selectStatus(status):
            self.status = status
            loved = false
        case let .selectFormat(format): self.format = format
        // A friend's shelf offers no genre pill.
        case .selectGenre: break
        case let .menu(book, .take):
            Task {
                await model.take(book.id) {
                    try await client.addBook(friendId, book.id, .toRead, book.format)
                }
            }
        case let .menu(_, .openSeries(id)): openSeries = SeriesDestinationID(id: id)
        case let .menu(_, .openAuthor(key, name)): openAuthor = AuthorDestination(key: key, name: name)
        case let .reached(id):
            guard model.hasMore, let index = model.rows.firstIndex(where: { $0.id == id }),
                  model.rows.count - index <= 15 else { return }
            Task {
                await model.loadMore(fetch: fetch)
                noteFormats()
            }
        case .loadMore:
            Task {
                await model.loadMore(fetch: fetch)
                noteFormats()
            }
        case .refresh: Task { await model.load(query: query, fetch: fetch) }
        case .menu, .selectFavorite: break
        }
    }

    /// The pills offer every format the friend's books shown so far hold,
    /// as the reader's own "Livres" does; a format chosen keeps them as they are.
    private func noteFormats() {
        guard format == nil else { return }
        let held = Set(model.rows.map(\.book.format))
        formats = BookFormat.allCases.filter { held.contains($0) || formats.contains($0) }
    }

    private var query: String { Self.query(status: status, loved: loved, format: format) }

    private static func query(status: ReadingStatus?, loved: Bool, format: BookFormat?) -> String {
        "\(loved ? "loved" : status?.rawValue ?? "all")-\(format?.rawValue ?? "all")"
    }

    private var fetch: FriendShelfListModel<FriendBook>.Fetch {
        let (client, friendId, status, loved, format) = (client, friendId, status, loved, format)
        return { after in
            let page = try await client.libraryPage(friendId, status, loved, format, after)
            return (page.books, page.hasMore)
        }
    }
}

#Preview {
    NavigationStack {
        FriendLibraryScreen(friendId: "camille", friendName: "Camille", client: .preview)
    }
}

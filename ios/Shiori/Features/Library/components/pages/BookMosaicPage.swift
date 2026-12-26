import SwiftUI

/// Everything "Livres" can ask for.
enum BookShelfAction {
    case openBook(Book)
    case selectStatus(ReadingStatus?)
    case selectFavorite(Bool)
    case selectFormat(BookFormat?)
    case selectGenre(BookGenre?)
    case menu(Book, BookQuickAction)
    case reached(String)
    case loadMore
    case refresh
}

/// "Livres", as Photos lays out a library: the covers alone, five by
/// row, edge to edge, under the month each was shelved in — the whole library
/// at a glance. No title: each cover's foot carries how far a book under way
/// has got, "60%", else its stars, a white heart for a favourite, and a tap
/// opens the book. A menu in the toolbar narrows
/// the mosaic to one reading status and to the favourites — then titled
/// "Coups de cœur", under their year. Its pills narrow it to a genre, as the
/// pile's do: a genre tile of the Library opens it on its own. On the
/// reader's own "Coups de cœur", a button beside the menu sends the list to a
/// friend.
/// Every shelf of the reader's books opens here: the rails' headers, the
/// pile's, the statistics.
///
/// A friend's "Livres" is this same page over their books, with the friend's
/// long press, which leaves their record alone.
struct BookMosaicPage: View {
    var title = BookShelf.all.title
    let sections: [ListSection<Book>]
    /// On a friend's shelf, whether the reader holds a book already: the long
    /// press is then the friend's. Nil on the reader's own.
    var ownedByReader: ((Book) -> Bool)?
    var formats: [BookFormat] = []
    var selectedFormat: BookFormat?
    /// The genre pills, which take the place of the formats' on the
    /// reader's own shelf, and the one chosen.
    var genres: [BookGenre] = []
    var selectedGenre: BookGenre?
    var selectedStatus: ReadingStatus?
    /// Whether the favourites alone are kept; nil where the menu offers no
    /// such choice, on a friend's shelf, which is not the reader's to send.
    var favorite: Bool?
    /// A friend's shelf opened on what they made of their books, which has no
    /// filter menu; nil for any other shelf.
    var verdict: Verdict?
    let isLoading: Bool
    let errorMessage: String?
    let hasMore: Bool
    let loadMoreFailed: Bool
    let onAction: (BookShelfAction) -> Void

    /// What a friend made of the books shown: liked, four stars to hearts, or
    /// their favourites alone.
    enum Verdict { case liked, loved }

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 2), count: 5)

    /// The books given up on, in black and white and dimmed, as a poster
    /// draws one; their stars stay white.
    private var isShowingDropped: Bool { selectedStatus == .dropped }

    /// Whether the reader has favourites to send: a genre or a format with
    /// none of them empties the page, not the list. A book given up on is
    /// never in it.
    private var sharesLoved: Bool {
        favorite == true && !isShowingDropped
            && (!sections.isEmpty || selectedGenre != nil || selectedFormat != nil)
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if genres.count > 1 {
                    // The formats sit in the menu then; one chosen leads the
                    // genres, with its cross.
                    FilterPills(
                        pills: genres.map { FilterPills.Pill(id: $0.rawValue, label: $0.label) },
                        selected: selectedGenre?.rawValue,
                        onSelect: { onAction(.selectGenre($0.flatMap(BookGenre.init(rawValue:)))) },
                        chip: selectedFormat?.shelfLabel,
                        onClearChip: { onAction(.selectFormat(nil)) }
                    )
                    .animation(.smooth, value: selectedFormat)
                    .padding(.bottom, 8)
                } else if formats.count > 1 {
                    FilterPills(
                        pills: formats.map { FilterPills.Pill(id: $0.rawValue, label: $0.shelfLabel) },
                        selected: selectedFormat?.rawValue
                    ) { onAction(.selectFormat($0.flatMap(BookFormat.init(rawValue:)))) }
                    .padding(.bottom, 8)
                }
                if isShowingDropped {
                    Text("Les livres arrêtés en cours de route. Ils ne comptent pas comme lus et n'apparaissent nulle part ailleurs dans la bibliothèque.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 20)
                        .padding(.bottom, 8)
                        .transition(.opacity)
                }
                if sections.isEmpty, isLoading {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 80)
                } else if sections.isEmpty, let errorMessage {
                    EmptyState.failure("Bibliothèque indisponible", message: errorMessage) { onAction(.refresh) }
                        .padding(.top, 60)
                } else if sections.isEmpty, verdict == .liked {
                    EmptyState(
                        systemImage: "heart",
                        title: "Aucun livre aimé",
                        message: "Aucun livre de cette bibliothèque n'a encore quatre étoiles ou un cœur."
                    )
                    .padding(.top, 60)
                    .transition(.opacity)
                } else if sections.isEmpty, favorite == true || verdict == .loved {
                    Group {
                        if ownedByReader != nil {
                            EmptyState(
                                systemImage: "heart",
                                title: "Aucun coup de cœur",
                                message: "Aucun livre de cette bibliothèque n'est encore un coup de cœur."
                            )
                        } else {
                            EmptyState(
                                systemImage: "heart",
                                title: "Aucun coup de cœur",
                                message: "Les livres que vous aimez s'afficheront ici."
                            )
                        }
                    }
                    .padding(.top, 60)
                    .transition(.opacity)
                } else if sections.isEmpty, selectedGenre != nil {
                    // A genre with no book under the status chosen.
                    EmptyState(systemImage: "book.closed", title: "Aucun livre")
                        .assetSymbol("book-slash")
                        .padding(.top, 60)
                        .transition(.opacity)
                } else if sections.isEmpty, let selectedStatus {
                    EmptyState(
                        systemImage: selectedStatus.symbol,
                        title: "Aucun livre",
                        message: "Aucun livre de la bibliothèque n'a ce statut."
                    )
                    .padding(.top, 60)
                } else if sections.isEmpty, selectedFormat != nil {
                    // A format pill that keeps nothing.
                    EmptyState(
                        systemImage: "books.vertical",
                        title: "Aucun livre",
                        message: "Aucun livre ne correspond à ces filtres."
                    )
                    .padding(.top, 60)
                    .transition(.opacity)
                } else if sections.isEmpty {
                    // No filter, and nothing on the shelf: never a blank page.
                    Group {
                        if ownedByReader != nil {
                            EmptyState(
                                systemImage: "book.pages",
                                title: "Aucun livre",
                                message: "Aucun livre n'a été ajouté à cette bibliothèque."
                            )
                        } else {
                            EmptyState(
                                systemImage: "book.pages",
                                title: "Votre bibliothèque est vide",
                                message: "Scannez la couverture d'un livre pour commencer."
                            )
                        }
                    }
                    .padding(.top, 60)
                    .transition(.opacity)
                }
                ForEach(sections) { section in
                    Text(section.title)
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 20)
                        .padding(.top, 14)
                        .padding(.bottom, 8)
                        .accessibilityAddTraits(.isHeader)
                        .transition(.opacity)
                    LazyVGrid(columns: columns, spacing: 2) {
                        ForEach(section.rows) { book in
                            Button { onAction(.openBook(book)) } label: {
                                GeometryReader { proxy in
                                    BookCover(
                                        book: book,
                                        width: proxy.size.width,
                                        showsFormatBadge: false,
                                        cornerRadius: 0
                                    )
                                    .saturation(isShowingDropped ? 0 : 1)
                                    .overlay { if isShowingDropped { Color.black.opacity(PosterLabel.setAsideDimming) } }
                                }
                                .aspectRatio(2 / 3, contentMode: .fit)
                                .overlay(alignment: .bottom) { MosaicRating(book: book) }
                                .clipped()
                                .contentShape(.rect)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text(book.title))
                            .modifier(MosaicMenu(book: book, ownedByReader: ownedByReader) { onAction(.menu(book, $0)) })
                            .onAppear { onAction(.reached(book.id)) }
                            .transition(.homeCard)
                        }
                    }
                }
                if hasMore {
                    LoadMoreRow(
                        failed: loadMoreFailed,
                        loadingLabel: "Chargement de la suite",
                        onLoadMore: { onAction(.loadMore) }
                    )
                    .padding(.top, 20)
                }
            }
            .padding(.bottom, 32)
            .animation(.smooth, value: selectedGenre)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(title)
        .refreshable(until: isLoading) { onAction(.refresh) }
        .toolbar {
            if sharesLoved {
                ToolbarItem(placement: .primaryAction) { ShareListsButton(list: .loved) }
                ToolbarSpacer(.fixed, placement: .primaryAction)
            }
            // The books a friend liked or loved are few: nothing to narrow.
            if verdict == nil {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Picker("Statut", selection: Binding(
                            get: { selectedStatus },
                            set: { onAction(.selectStatus($0)) }
                        )) {
                            Label("Tout", systemImage: "line.3.horizontal.decrease").tag(ReadingStatus?.none)
                            // In the order a book lives through them, as a friend's library.
                            ForEach([ReadingStatus.reading, .toRead, .read, .dropped]) { status in
                                Label(status.shelfTitle, systemImage: status.symbol)
                                    .tag(ReadingStatus?.some(status))
                            }
                        }
                        if let favorite {
                            Divider()
                            Toggle(isOn: Binding(get: { favorite }, set: { onAction(.selectFavorite($0)) })) {
                                Label("Coups de cœur", systemImage: "heart.fill")
                            }
                        }
                        // The genres take the pills: the formats come here.
                        if genres.count > 1, formats.count > 1 {
                            Divider()
                            Picker("Format", selection: Binding(
                                get: { selectedFormat },
                                set: { onAction(.selectFormat($0)) }
                            )) {
                                ForEach(formats, id: \.self) { format in
                                    Text(format.shelfLabel).tag(BookFormat?.some(format))
                                }
                            }
                        }
                    } label: {
                        // The favourites wear the heart beside the status: the
                        // title already says "Coups de cœur", and a longer label
                        // pushed the menu into the bar's overflow.
                        ShelfFilterLabel(
                            symbol: favorite == true ? "heart.fill" : selectedStatus?.symbol ?? "line.3.horizontal.decrease",
                            title: selectedStatus?.shelfTitle ?? String(localized: "Tout")
                        )
                    }
                    .accessibilityIdentifier("all-books-status-filter")
                }
            }
        }
    }
}

/// The long press of a cover: the reader's own menu, or a friend's.
private struct MosaicMenu: ViewModifier {
    let book: Book
    let ownedByReader: ((Book) -> Bool)?
    let onAction: (BookQuickAction) -> Void

    func body(content: Content) -> some View {
        if let ownedByReader {
            content.friendBookContextMenu(book, owned: ownedByReader(book), onAction: onAction)
        } else {
            content.bookContextMenu(book, onAction: onAction)
        }
    }
}

/// What a cover's foot says in the mosaic: how far a book under way has got,
/// "60%", even one read before and rated; else a white heart for a favourite,
/// else its stars. Nothing on a book not rated yet, nor on one under way whose
/// progress nobody knows: never a "0%" that is not true.
enum LibraryMosaicFoot: Equatable {
    case progress(String)
    case favorite
    case stars(Double)

    init?(_ book: Book) {
        if let progress = book.progressUnderWayLabel { self = .progress(progress) }
        else if book.status == .reading { return nil }
        else if book.favorite { self = .favorite }
        else if let rating = book.shownRating { self = .stars(rating) }
        else { return nil }
    }
}

/// A cover's foot: its progress, heart or stars, in white on a blur of the cover.
private struct MosaicRating: View {
    let book: Book

    @ScaledMetric(relativeTo: .caption2) private var size: CGFloat = 10

    var body: some View {
        if let foot = LibraryMosaicFoot(book) {
            CoverFoot {
                switch foot {
                case let .progress(label):
                    Text(label)
                        .font(.system(size: size, weight: .semibold))
                        .monospacedDigit()
                case .favorite:
                    Image(systemName: "heart.fill")
                        .font(.system(size: size))
                        .accessibilityLabel(Text("Coup de cœur"))
                case let .stars(rating):
                    RatingStars(rating: rating, font: .system(size: size * 0.8), monochrome: true)
                }
            }
        }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        BookMosaicPage(
            sections: ListSection.byMonth(Showcase.shelved, on: \.shelvedAt),
            formats: [.book, .manga],
            isLoading: false,
            errorMessage: nil,
            hasMore: false,
            loadMoreFailed: false
        ) { _ in }
    }
}

#Preview("Genre") {
    NavigationStack {
        BookMosaicPage(
            sections: ListSection.byMonth(Showcase.shelved.filter { $0.genre == .scienceFiction }, on: \.shelvedAt),
            genres: [.scienceFiction, .fantasy, .thriller],
            selectedGenre: .scienceFiction,
            isLoading: false,
            errorMessage: nil,
            hasMore: false,
            loadMoreFailed: false
        ) { _ in }
    }
}

#Preview("Genre, empty") {
    NavigationStack {
        BookMosaicPage(
            sections: [],
            genres: [.scienceFiction, .fantasy, .thriller],
            selectedGenre: .thriller,
            selectedStatus: .dropped,
            isLoading: false,
            errorMessage: nil,
            hasMore: false,
            loadMoreFailed: false
        ) { _ in }
    }
}

#Preview("Loved") {
    NavigationStack {
        BookMosaicPage(
            title: BookShelf.loved.title,
            sections: ListSection.byYear(Showcase.shelved.filter(Showcase.isLoved), on: \.shelvedAt),
            favorite: true,
            isLoading: false,
            errorMessage: nil,
            hasMore: false,
            loadMoreFailed: false
        ) { _ in }
    }
}

#Preview("Dropped") {
    NavigationStack {
        BookMosaicPage(
            sections: ListSection.byMonth(Showcase.shelved.filter { $0.status == .dropped }, on: \.shelvedAt),
            selectedStatus: .dropped,
            isLoading: false,
            errorMessage: nil,
            hasMore: false,
            loadMoreFailed: false
        ) { _ in }
    }
}
#endif

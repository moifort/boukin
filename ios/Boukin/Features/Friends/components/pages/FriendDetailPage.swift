import SwiftUI

/// Everything a friend's page can ask for.
enum FriendAction {
    /// A cover of their statistics' years.
    case openBook(Book)
    case openLoved
    case openLibrary
    case openSeries
    case openPile
    case openWishlist
    /// One of their friends who is the reader's too.
    case openFriend(FriendOfFriend)
    /// One of their friends who is not the reader's: send them the reader's
    /// invitation.
    case inviteFriend(FriendOfFriend)
    case refresh
}

/// A friend's page, drawn as an author's or a narrator's is: their avatar over
/// the cover they are reading blurred, their first name, since when the two
/// share, their figures, the bars of their books by year; the rows of their
/// books, series, pile and wishlist, the people they share with, then every
/// year they read as its covers. Dark, as the statistics are drawn.
struct FriendDetailPage: View {
    let name: String
    let avatar: AccountAvatar
    /// Nil until the friends list answered, or for somebody no longer a friend.
    let friend: Friend?
    /// The cover their avatar stands on: the book they are reading.
    let backdropURL: URL?
    /// Nil while it loads, or when it failed: the page stops at the rows.
    let statistics: FriendStatistics?
    let isLoading: Bool
    let errorMessage: String?
    /// The people they share with, the reader aside; empty draws no rail.
    var friendsOfFriend: [FriendOfFriend] = []
    /// The showcase's: the friend of a friend whose invitation is being confirmed.
    var shownInviting: FriendOfFriend?
    /// The showcase's: the year enlarged on the first frame.
    var shownEnlargedYear: Int?
    let onAction: (FriendAction) async -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    private static let portraitSize: CGFloat = 160

    var body: some View {
        Group {
            if let friend {
                content(friend)
                    .transition(.opacity)
            } else if isLoading {
                // Opened from an avatar: the hero is there on the first frame.
                ScrollView {
                    VStack(spacing: 14) {
                        portrait
                        Text(name)
                            .font(.title.weight(.bold))
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 20)
                        ProgressView()
                            .padding(.top, 28)
                    }
                    .frame(maxWidth: .infinity)
                }
                .heroBarEdge()
                .ignoresSafeArea(edges: .top)
                .transition(.opacity)
            } else {
                EmptyState.failure(
                    "Fiche indisponible",
                    message: errorMessage ?? String(localized: "Ce lecteur ne partage plus sa bibliothèque avec vous.")
                ) { await onAction(.refresh) }
            }
        }
        .animation(.smooth, value: friend == nil)
        .background(.black)
        // Dark in both schemes: its statistics are drawn white on black.
        .environment(\.colorScheme, .dark)
        // The name stays the page's title for the Back button's history, but
        // the bar does not show it: the hero says it, as on an author's page.
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(removing: .title)
        .refreshable { await onAction(.refresh) }
    }

    private func send(_ action: FriendAction) {
        Task { await onAction(action) }
    }

    private var portrait: some View {
        AccountAvatarView(avatar: avatar, firstName: name, size: Self.portraitSize)
            .shadow(color: .black.opacity(0.4), radius: 18, y: 10)
            .padding(.top, TabSelection.standAtTop(in: sizeClass) ? 84 : 128)
    }

    private func content(_ friend: Friend) -> some View {
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    // The bars sit close between the figures and the rows.
                    VStack(alignment: .leading, spacing: 20) {
                        hero(friend)
                        if let statistics {
                            statisticsParts(statistics, .chart)
                        }
                        links
                    }
                    if !friendsOfFriend.isEmpty {
                        FriendsOfFriendRail(
                            name: friend.displayName,
                            people: friendsOfFriend,
                            onOpen: { send(.openFriend($0)) },
                            onInvite: { send(.inviteFriend($0)) },
                            shownInviting: shownInviting
                        )
                        .padding(.top, 10)
                        .transition(.opacity)
                    }
                    if let statistics {
                        statisticsParts(statistics, .years, scroll: scroll)
                            .padding(.top, 10)
                    }
                }
                .padding(.bottom, 32)
                .animation(.smooth, value: statistics == nil)
                .animation(.smooth, value: friendsOfFriend.isEmpty)
                .foldsEnlargedYearOnTap()
            }
            // The bar's buttons float over the portrait as it scrolls.
            .heroBarEdge()
            .ignoresSafeArea(edges: .top)
        }
    }

    /// Their bars, counting books alone, or their years as covers.
    private func statisticsParts(
        _ statistics: FriendStatistics, _ parts: StatisticsSections.Parts, scroll: ScrollViewProxy? = nil
    ) -> some View {
        StatisticsSections(
            dashboard: statistics.dashboard,
            years: statistics.years,
            onOpenBook: { send(.openBook($0)) },
            // An iPad has room for the pages and the hours beside them.
            booksOnly: !TabSelection.standAtTop(in: sizeClass),
            parts: parts,
            // Their last four years, « Voir plus » unfolds the rest.
            firstYears: 4,
            chartTopPadding: 4,
            chartBarHeight: 52,
            scroll: scroll,
            shownEnlargedYear: shownEnlargedYear
        )
        .transition(.opacity)
    }

    // MARK: - Rows

    /// What the Amis tab's rows opened: their favourites, books, series, pile
    /// and wishlist.
    private var links: some View {
        LinkRowGrid {
            LibraryLinkRow(symbol: "heart", title: BookShelf.loved.title) { send(.openLoved) }
                .accessibilityIdentifier("friend-loved")
            LibraryLinkRow(symbol: "book.pages", title: String(localized: "Livres")) { send(.openLibrary) }
                .accessibilityIdentifier("friend-library")
            LibraryLinkRow(symbol: "square.stack", title: String(localized: "Séries")) { send(.openSeries) }
                .accessibilityIdentifier("friend-series")
            LibraryLinkRow(symbol: "books.vertical", title: BookShelf.toRead.title) { send(.openPile) }
                .accessibilityIdentifier("friend-pile")
            LibraryLinkRow(symbol: "bookmark", title: String(localized: "Liste d'envies")) { send(.openWishlist) }
                .accessibilityIdentifier("friend-wishlist")
        }
        .padding(.horizontal, 20)
    }

    // MARK: - Hero

    private func hero(_ friend: Friend) -> some View {
        VStack(spacing: 14) {
            portrait
            VStack(spacing: 4) {
                Text(friend.displayName)
                    .font(.title.weight(.bold))
                    .multilineTextAlignment(.center)
                Text("Amis depuis \(friend.since.formatted(.dateTime.month(.wide).year()))")
                    .font(.subheadline)
                    .foregroundStyle(.heroSecondary)
            }
            .padding(.horizontal, 20)
            figures(friend)
                .padding(.horizontal, 20)
                .padding(.top, 4)
        }
        .frame(maxWidth: .infinity)
        .background(alignment: .top) {
            CoverBackdrop(url: backdropURL, fadeHeight: 240, ground: .black)
                .frame(height: 600)
                .animation(.smooth, value: backdropURL)
        }
    }

    /// Their shelf in figures, spread across the width as an author's are:
    /// the books shared, read this year, on the pile, hearted. Once their
    /// statistics are in, the year, the pile and the hearts are theirs, so the
    /// hero and the bars under it never disagree.
    private func figures(_ friend: Friend) -> some View {
        let dashboard = statistics?.dashboard
        let year = dashboard?.currentYear ?? Calendar.current.component(.year, from: .now)
        let items: [(value: Int, label: String)] = [
            (friend.bookCount, friend.bookCount > 1 ? String(localized: "livres") : String(localized: "livre")),
            (dashboard?.readThisYear ?? friend.readThisYear, String(localized: "lus en \(String(year))")),
            (dashboard?.toReadCount ?? friend.toReadCount, String(localized: "à lire")),
            (dashboard?.favoriteCount ?? friend.favoriteCount, String(localized: "coups de cœur")),
        ]
        return HStack(alignment: .top) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                VStack(spacing: 2) {
                    Text(item.value.formatted())
                        .font(.headline)
                        .contentTransition(.numericText())
                    Text(item.label.localizedUppercase)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

#Preview {
    NavigationStack {
        FriendDetailPage(
            name: Friend.previews[0].displayName, avatar: Friend.previews[0].avatar, friend: Friend.previews[0],
            backdropURL: FriendsShelf.preview.reading.first?.book.book.coverURL,
            statistics: FriendStatistics(dashboard: .preview, years: ReadingYear.preview),
            isLoading: false, errorMessage: nil, friendsOfFriend: FriendOfFriend.previews
        ) { _ in }
    }
}

#Preview("Loading") {
    NavigationStack {
        FriendDetailPage(
            name: "Camille", avatar: .initials, friend: nil, backdropURL: nil, statistics: nil,
            isLoading: true, errorMessage: nil
        ) { _ in }
    }
}

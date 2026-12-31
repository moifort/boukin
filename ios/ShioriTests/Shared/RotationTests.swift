import SwiftUI
import Testing
@testable import Shiori

/// Every screen of an iPad turned both ways: held upright after having been
/// held wide, then wide again, a page is as wide as the screen. One that keeps
/// a width measured before the turn is cut at both edges.
/// On an iPhone's simulator the pages keep their phone branches: run it on an
/// iPad's (`SHIORI_SIMULATOR`) for what only a tablet draws.
/// A new screen joins `Screen`, drawn from fixtures: a connected one would ask
/// the server.
@MainActor
@Suite(.serialized)
struct RotationTests {
    /// The iPad mini's, the narrowest: upright, wide, and wide beside its sidebar.
    private static let upright = CGSize(width: 744, height: 1133)
    private static let wide = CGSize(width: 1133, height: 744)
    private static let besideSidebar = CGSize(width: 853, height: 744)

    enum Screen: String, CaseIterable {
        case home, statistics, insights
        case library, books, series, author, narrator, pile, pileBooks, pileSeries
        case wishlist, wishlistBooks, wishlistSeries
        case news, friends, friend
        case book, seriesPage, player, settings, suggestion, awaited, review

        @MainActor var page: AnyView {
            switch self {
            case .home: Self.alone(HomePage(
                    dashboard: .preview, wishlist: .preview, discoveries: .preview, isCompact: true, isTablet: true
                ) { _ in })
            case .statistics: Self.showcase("statistics")
            case .insights:
                Self.alone(GenreInsightsPage(insights: .preview, books: ReadingYear.preview.flatMap(\.books)) { _ in })
            case .library:
                Self.alone(LibraryShelvesPage(
                    shelves: Showcase.libraryShelves(view: ShelvesView()),
                    formats: Showcase.libraryShelves(view: ShelvesView()).formats,
                    selectedFormat: nil, isLoading: false, errorMessage: nil
                ) { _ in })
            case .books:
                Self.alone(BookMosaicPage(
                    sections: ListSection.byMonth(Showcase.shelved, on: \.shelvedAt), formats: [.book, .manga],
                    isLoading: false, errorMessage: nil, hasMore: false, loadMoreFailed: false
                ) { _ in })
            case .series:
                Self.alone(SeriesShelfPage(
                    upNext: SeriesFixtures.followed.upNext,
                    releases: SeriesFixtures.followed.compactMap { saga in saga.announced.map { (saga, $0) } },
                    filters: SeriesShelfFilter.offered(for: SeriesFixtures.followed), filter: .all,
                    series: SeriesFixtures.followed, isLoading: false, errorMessage: nil
                ) { _ in })
            case .author:
                Self.alone(AuthorDetailPage(name: "Robin Hobb", page: .preview, isLoading: false, errorMessage: nil) { _ in })
            case .narrator:
                Self.alone(NarratorDetailPage(
                    name: "Bernard Gabay", page: .preview, isLoading: false, errorMessage: nil
                ) { _ in })
            case .pile:
                Self.alone(PilePage(
                    pile: Showcase.pile(view: ShelvesView()), upNext: SeriesFixtures.followed.upNext,
                    genres: Showcase.pile(view: ShelvesView()).genres, isLoading: false, errorMessage: nil
                ) { _ in })
            case .pileBooks:
                Self.alone(PileBooksPage(
                    months: Self.pileEntries.months(), genres: Self.pileEntries.genres,
                    reasons: Self.pileEntries.reasons
                ) { _ in })
            case .pileSeries: Self.alone(PileSeriesPage(series: SeriesFixtures.followed.upNext.map(\.series)) { _ in })
            case .wishlist:
                Self.alone(WishlistPage(
                    wishlist: .preview, genres: Wishlist.preview.genres, isLoading: false, errorMessage: nil
                ) { _ in }.environment(KnownPeople.preview()))
            case .wishlistBooks:
                Self.alone(WishlistBooksPage(
                    title: "Livres", months: Wishlist.preview.months(), genres: Wishlist.preview.genres,
                    sources: Wishlist.preview.sources, offersAvailable: true
                ) { _ in })
            case .wishlistSeries:
                Self.alone(WishlistSeriesPage(
                    series: Wishlist.preview.series, genres: Wishlist.preview.genres, formats: [.book, .audiobook]
                ) { _ in })
            case .news: Self.showcase("news-full")
            case .friends: Self.showcase("friends-many")
            case .friend:
                Self.alone(FriendDetailPage(
                    name: Friend.previews[0].displayName, avatar: Friend.previews[0].avatar,
                    friend: Friend.previews[0], backdropURL: nil,
                    statistics: FriendStatistics(dashboard: .preview, years: ReadingYear.preview),
                    isLoading: false, errorMessage: nil, friendsOfFriend: FriendOfFriend.previews
                ) { _ in })
            case .book: Self.alone(BookPage(previewing: .preview))
            case .seriesPage: Self.showcase("series")
            case .player: Self.showcase("player")
            case .settings: Self.showcase("settings")
            case .suggestion: Self.showcase("suggestion")
            case .awaited: Self.showcase("awaited-series")
            case .review: Self.showcase("scan-review")
            }
        }

        @MainActor private static var pileEntries: [PileShelfEntry] {
            Showcase.pile(view: ShelvesView(), complete: true).shelfEntries
        }

        @MainActor private static func alone(_ page: some View) -> AnyView {
            AnyView(NavigationStack { page })
        }

        /// A page its debug screen draws from fixtures alone, in the tab it lives under.
        @MainActor private static func showcase(_ name: String) -> AnyView {
            #expect(ShowcaseScreen.names.contains(name))
            return AnyView(ShowcaseScreen(name: name))
        }
    }

    @Test(arguments: Screen.allCases)
    func aScreenTurnedTakesTheWidthItIsGiven(_ screen: Screen) async throws {
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        let host = UIHostingController(rootView: screen.page)
        host.traitOverrides.horizontalSizeClass = .regular
        window.rootViewController = host
        window.isHidden = false
        defer { window.isHidden = true }

        for size in [Self.wide, Self.upright, Self.besideSidebar, Self.upright, Self.wide] {
            window.frame = CGRect(origin: .zero, size: size)
            // A width measured on one pass is laid out on the next.
            for _ in 0..<4 {
                window.layoutIfNeeded()
                try await Task.sleep(for: .milliseconds(30))
            }
            for scroll in Self.scrollViews(in: host.view) {
                #expect(
                    scroll.bounds.width <= size.width + 1,
                    "\(screen.rawValue): a list \(scroll.bounds.width) wide in \(size.width)"
                )
                // The page itself: a rail in it is wider than the screen on purpose.
                guard scroll.bounds.height > size.height / 2 else { continue }
                #expect(
                    scroll.contentSize.width <= scroll.bounds.width + 1,
                    "\(screen.rawValue): \(scroll.contentSize.width) drawn in \(scroll.bounds.width)"
                )
            }
        }
    }

    private static func scrollViews(in view: UIView) -> [UIScrollView] {
        view.subviews.flatMap { scrollViews(in: $0) } + [view as? UIScrollView].compactMap(\.self)
    }
}

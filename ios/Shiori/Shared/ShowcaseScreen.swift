#if DEBUG
import SwiftUI

/// A page deeper than a tab, opened alone from its fixtures by
/// `-showcase-screen <name>`, so `scripts/device-capture.sh` captures it on the
/// iPhone without a tap. The names are Android's `preview` extras
/// (`DebugPreviews.kt`), so one name opens the same page on both.
struct ShowcaseScreen: View {
    let name: String
    /// Live on the settings, so the whole window can be seen turning over.
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system

    /// The names this view draws; any other leaves the app on its tabs.
    static let names: Set<String> = Set([
        "goodreads", "goodreads-explain", "goodreads-reading", "goodreads-books",
        "goodreads-done", "goodreads-source", "subscription-trial", "subscription-lapsed",
        "premium", "libraries", "libraries-all", "goodreads-same-book", "goodreads-progress",
        "goodreads-not-goodreads", "goodreads-empty", "player-sleep", "player-queue", "settings", "preparation", "kindle", "audible",
        "kindle-library", "audible-library", "kindle-source", "audible-source", "review",
        "scan-analyzing", "shelf-detecting", "title-searching",
        "add-sheet", "scan-no-result", "scan-failed", "shelf-checklist", "settings-blocked", "settings-not-asked", "notifications", "notifications-blocked", "notifications-not-asked", "settings-free", "settings-audible-only", "settings-exporting", "settings-export-failed", "settings-export-empty", "grid-size", "changelog", "profile", "profile-free", "avatar-picker", "premium-spent",
        "premium-member", "premium-member-store",
        "book", "book-awaiting", "demo-book", "demo-series", "demo-sync", "demo-sync-done", "demo-scan", "friend-book", "friend-book-unowned", "author-work", "author-work-recording", "annex-volume", "narrated-recording", "reading-progress", "reading-progress-saving",
        "recommend-book", "recommend-book-sent", "recommend-sheet", "recommend-sent", "recommend-finished",
        "data-report", "data-report-other", "data-report-sent",
        "friend-book-recommended", "book-friend-comments", "friend-book-comments", "book-gift", "gift-sheet", "gift-sheet-filled",
        "recommendation-sheet", "recommendation-sheet-filled", "awaited-recommendable", "awaited-recommended-words",
        "site-book", "series", "shelf", "scan-review", "player", "wishlist", "wishlist-books", "wishlist-undated", "wishlist-recommended", "wishlist-series", "wish", "wish-discovery", "pile", "pile-books", "pile-series",
        "library-share", "share-lists", "share-lists-loved", "share-lists-year", "share-lists-empty", "books", "books-loved", "books-pile", "books-genre", "books-genre-empty",
        "news-full", "news-no-favorites", "news-series-headline", "suggestion", "awaited-series", "awaited-recommended", "awaited-unsold", "awaited-on-sale", "awaited-preorder", "series-not-heard", "series-undated", "announced-volume-out", "announced-volume-out-audio", "announced-by-publisher", "announced-by-publisher-long", "announced-by-platform", "statistics", "statistics-first", "friend-page", "friend-page-invite", "friend-page-invited", "friend-page-resend", "friend-page-year", "friend-pile", "friend-loved", "friend-liked", "friend-loved-empty", "friend-series-empty", "series-empty", "set-aside-empty", "authors-empty", "wishlist-series-empty", "friend-wishlist", "friend-wish", "friends-one", "friends-between", "friends-empty", "friends-many", "friends-five", "friends-nine", "friends-ten",
        "genres", "genres-first", "genre", "genre-popular", "genre-pile",
        "onboarding-audible", "onboarding-kindle", "onboarding-goodreads",
        "onboarding-audible-connected", "onboarding-audible-failed", "onboarding-amazon",
        "author", "author-empty", "narrator", "influencer", "influencer-edit", "influencer-pending", "influencers", "influencers-az", "influencers-loved", "influencers-loved-empty", "search", "search-empty", "search-results", "search-none",
        "placeholder-covers", "shelf-checklist-hard",
    ]).union(ShowcaseTips.names)

    /// A sample of the books behind the genre preview's figures, as when
    /// the years snapshot holds only part of the shelf.
    private static let genreBooks: [Book] = {
        let covers: [(BookGenre, BookFormat, [String])] = [
            (.fantasy, .book, ["fourth-wing", "nom-du-vent", "sorceleur-01", "peur-du-sage", "dcc-01"]),
            (.scienceFiction, .book, ["hyperion", "dune", "fondation", "projet-derniere-chance"]),
            (.crime, .book, ["dernier-meurtre", "maison-vide"]),
            (.thriller, .book, ["shibumi", "silo"]),
            (.historicalFiction, .book, ["notre-dame", "germinal"]),
            (.essay, .book, ["sapiens"]),
            (.adventure, .manga, ["one-piece-01", "one-piece-02"]),
            (.horror, .book, ["buffalo-hunter"]),
            (.literaryFiction, .book, ["etranger"]),
            (.historicalFiction, .bandeDessinee, ["chateau-animaux-01"]),
        ]
        return covers.flatMap { genre, format, slugs in
            slugs.map { slug in
                Book(
                    id: slug, title: genre.label, authors: [], format: format, genre: genre,
                    coverURL: Showcase.cover(slug), status: .read
                )
            }
        }
    }()

    /// A genre's page on the showcase's covers.
    private static func genreContent(_ genre: BookGenre) -> GenreContent {
        func waiting(_ slug: String, _ title: String, _ author: String, days: Double) -> Book {
            var book = Book(
                id: slug, title: title, authors: [author], genre: genre, coverURL: Showcase.cover(slug), status: .toRead
            )
            book.shelvedAt = Showcase.daysAgo(days)
            return book
        }
        func popular(_ slug: String, _ title: String, _ author: String, _ stars: Double, _ count: Int) -> AcclaimedBook {
            AcclaimedBook(
                id: slug, key: slug, format: .book, genre: genre, stars: stars, ratingsCount: count,
                release: Release(
                    key: slug, title: title, authors: [author], releaseFormat: .book, language: Showcase.local(.fr, .en),
                    state: .available, watched: false, coverURL: Showcase.cover(slug)
                )
            )
        }
        switch genre {
        case .scienceFiction:
            var winner = AwardWinner.preview
            winner.release.coverURL = Showcase.cover("buffalo-hunter")
            return GenreContent(
                pile: [
                    waiting("hyperion", Showcase.local("Hypérion", "Hyperion"), "Dan Simmons", days: 1),
                    waiting("ubik", "Ubik", "Philip K. Dick", days: 3),
                    waiting("murderbot", Showcase.local("Journal d'un AssaSynth", "The Murderbot Diaries"), "Martha Wells", days: 15),
                ],
                offers: GenreOffers(winners: [winner], popular: [
                    popular("fondation", Showcase.local("Fondation", "Foundation"), "Isaac Asimov", 4.9, 124),
                    popular("dune", "Dune", "Frank Herbert", 4.7, 1224),
                    popular("nuit-des-temps", Showcase.local("La Nuit des temps", "The Ice People"), "René Barjavel", 4.6, 361),
                    popular("silo", "Silo", "Hugh Howey", 4.6, 540),
                    popular("seul-sur-mars", Showcase.local("Seul sur Mars", "The Martian"), "Andy Weir", 4.6, 893),
                ])
            )
        case .fantasy:
            return GenreContent(offers: GenreOffers(popular: [
                popular("fourth-wing", "Fourth Wing", "Rebecca Yarros", 4.8, 721),
                popular("nom-du-vent", Showcase.local("Le Nom du vent", "The Name of the Wind"), "Patrick Rothfuss", 4.7, 512),
                popular("horde-du-contrevent", "La Horde du Contrevent", "Alain Damasio", 4.6, 407),
                popular("sorceleur-01", Showcase.local("Le Dernier Vœu", "The Last Wish"), "Andrzej Sapkowski", 4.6, 314),
            ]))
        default:
            return GenreContent(
                pile: [waiting(
                    "vingt-mille-lieues", Showcase.local("Vingt mille lieues sous les mers", "Twenty Thousand Leagues Under the Seas"),
                    "Jules Verne", days: 1
                )],
                offers: GenreOffers()
            )
        }
    }

    /// A friend's shelf that holds no book.
    private static let emptyFriendShelf: FriendsClient = {
        var client = FriendsClient.preview
        client.libraryPage = { _, _, _, _ in ([], false) }
        client.sagaPage = { _, _, _, _ in ([], false) }
        return client
    }()

    /// The reader's own series shelf, with no saga.
    private static let emptySeriesShelf: SeriesClient = {
        var client = SeriesClient.preview
        client.page = { _, _ in CursorPage(items: [], hasMore: false, endCursor: nil) }
        return client
    }()

    /// A friend's wishlist: the showcase wishes, without whom they came from.
    /// The previews' client, the work described as the server would describe it.
    /// The narrator's page with what they recorded, drawn with real covers.
    private static var narratorPage: NarratorPage {
        var page = NarratorPage.preview
        page.recordingsNotHeld = [
            AuthorWork(
                title: "Dune", publishedIn: 2021, coverURL: Showcase.cover("dune"),
                language: .fr,
                series: SeriesMembership(id: "dune--frank-herbert--audio~fr", name: "Dune", volume: 1, kind: .main),
                author: "Frank Herbert", format: .audiobook
            ),
            AuthorWork(
                title: "Fahrenheit 451", publishedIn: 2021, coverURL: Showcase.cover("fahrenheit-451"),
                language: .fr, author: "Ray Bradbury", format: .audiobook
            ),
            AuthorWork(
                title: "L'Étranger", publishedIn: 2019, coverURL: Showcase.cover("etranger"),
                language: .fr, author: "Albert Camus", format: .audiobook
            ),
        ]
        return page
    }

    private static var authorWorkClient: DiscoverClient {
        var client = DiscoverClient.preview
        client.describe = { Showcase.release(of: $0) ?? .preview }
        return client
    }

    private static var friendWishesClient: FriendsClient {
        var client = FriendsClient.preview
        let wishes = wishlist.wishes.map { wish in
            Wish(
                id: wish.id, title: wish.title, authors: wish.authors, format: wish.format,
                language: wish.language, seriesName: wish.seriesName, volume: wish.volume,
                coverURL: wish.coverURL, isbn13: wish.isbn13, genre: wish.genre, origin: wish.origin,
                originLabel: nil, friendId: nil, wishedAt: wish.wishedAt
            )
        }
        client.wishes = { _ in wishes }
        return client
    }

    /// The friend the friends' pages open on.
    private static var camille: Friend {
        Showcase.friendsWithAvatars.first { $0.userId == "camille" } ?? Showcase.friendsWithAvatars[0]
    }

    @State private var choices = GoodreadsChoices(preview: .preview)
    /// Held across redraws: a store made in `body` came back empty on each one, after the
    /// sheet's `.task` had already filled the first.
    @State private var subscriptions = SubscriptionStore()
    /// The volume opened from the review's row.
    @State private var reviewVolume: ScanVolumeSession?

    /// Five showcase covers standing on a dark shelf, the photo a shelf scan
    /// starts from; the boxes of `shelfBooks` frame them.
    private static let shelfSlugs = ["dune", "messie-de-dune", "fondation", "sorceleur-01", "etranger"]

    /// The photo's size, and each cover's: a 2:3 book standing on the plank.
    private static let shelfSize = CGSize(width: 1080, height: 470)
    private static let coverSize = CGSize(width: 196, height: 294)

    private static let shelfPhoto: UIImage = {
        UIGraphicsImageRenderer(size: shelfSize).image { context in
            let cg = context.cgContext
            // The back of the shelf, warm wood in low light.
            let wall = CGGradient(
                colorsSpace: CGColorSpaceCreateDeviceRGB(),
                colors: [
                    UIColor(red: 0.20, green: 0.14, blue: 0.10, alpha: 1).cgColor,
                    UIColor(red: 0.33, green: 0.23, blue: 0.15, alpha: 1).cgColor,
                ] as CFArray,
                locations: [0, 1]
            )!
            cg.drawLinearGradient(wall, start: .zero, end: CGPoint(x: 0, y: shelfSize.height), options: [])
            // The plank the books stand on.
            UIColor(red: 0.45, green: 0.31, blue: 0.19, alpha: 1).setFill()
            cg.fill(CGRect(x: 0, y: 392, width: shelfSize.width, height: 78))
            UIColor(red: 0.56, green: 0.40, blue: 0.25, alpha: 1).setFill()
            cg.fill(CGRect(x: 0, y: 392, width: shelfSize.width, height: 8))
            for (index, slug) in shelfSlugs.enumerated() {
                let box = shelfBox(index)
                let rect = CGRect(
                    x: box.minX * shelfSize.width, y: box.minY * shelfSize.height,
                    width: box.width * shelfSize.width, height: box.height * shelfSize.height
                )
                cg.saveGState()
                cg.setShadow(offset: CGSize(width: 0, height: 8), blur: 18, color: UIColor.black.withAlphaComponent(0.6).cgColor)
                UIColor.black.setFill()
                cg.fill(rect)
                cg.restoreGState()
                if let url = Showcase.cover(slug), let image = UIImage(contentsOfFile: url.path) {
                    // Aspect-filled into the 2:3 box, never stretched.
                    let scale = max(rect.width / image.size.width, rect.height / image.size.height)
                    let drawn = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                    cg.saveGState()
                    cg.clip(to: rect)
                    image.draw(in: CGRect(
                        x: rect.midX - drawn.width / 2, y: rect.midY - drawn.height / 2,
                        width: drawn.width, height: drawn.height
                    ))
                    cg.restoreGState()
                }
            }
        }
    }()

    private static func shelfBox(_ index: Int) -> CGRect {
        let gap = (shelfSize.width - 5 * coverSize.width) / 6
        let x = gap + Double(index) * (coverSize.width + gap)
        let y = 392 - coverSize.height
        return CGRect(
            x: x / shelfSize.width, y: y / shelfSize.height,
            width: coverSize.width / shelfSize.width, height: coverSize.height / shelfSize.height
        )
    }

    /// A page inside the app's tab bar, on the tab it lives under, as the
    /// reader sees it: the other tabs stand empty, nothing is ever tapped.
    private func inTab(_ tab: TabSelection, @ViewBuilder _ page: () -> some View) -> some View {
        let content = page()
        return TabView(selection: .constant(tab)) {
            ForEach([TabSelection.home, .library, .news, .friends]) { item in
                Tab(item.label, systemImage: item.symbol, value: item) {
                    if item == tab { content } else { Color.clear }
                }
            }
            Tab(
                TabSelection.scan.label, systemImage: TabSelection.scan.symbol,
                value: TabSelection.scan, role: Self.scanRole
            ) {
                Color.clear
            }
        }
    }

    /// The scan's review, a volume read off its cover and filled in.
    @ViewBuilder private var scanReview: some View {
            NavigationStack {
                ScanReviewPage(
                    draft: BookDraft(
                        title: Showcase.local("L'Œil de la Veuve du Chaos", "The Eye of the Bedlam Bride"),
                        authors: ["Matt Dinniman"],
                        publisher: Showcase.local("Bragelonne", "Ace"),
                        firstPublishedIn: 2023,
                        synopsis: Showcase.local(
                            """
                            Sixième étage du donjon : Carl et Princesse Beignet affrontent un \
                            immense jeu de chasse où chaque proie peut devenir chasseur, pendant \
                            que les spectateurs de la galaxie parient sur leur survie.
                            """,
                            """
                            The sixth floor of the dungeon: Carl and Princess Donut face a vast \
                            hunting game where any prey can turn hunter, while the galaxy's \
                            viewers bet on their survival.
                            """
                        ),
                        genre: .scienceFiction,
                        subgenres: ["LitRPG"],
                        pageCount: 712,
                        coverURL: Showcase.cover("dcc-06"),
                        series: SeriesMembership(
                            id: "dungeon-crawler-carl", name: "Dungeon Crawler Carl",
                            volume: 6, kind: .main
                        )
                    ),
                    isSaving: false,
                    sagaVolumes: Showcase.seriesPage(limit: 200, after: nil, mode: .all, state: nil)
                        .items.first { $0.seriesId == "dungeon-crawler-carl" }?.strip ?? []
                ) { _ in }
            }
    }

    /// The scan tab's role, as ContentView sets it.
    private static var scanRole: TabRole {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) { return .prominent }
        #endif
        return .search
    }

    /// Actu from its fixtures: the agenda with its large cards, the friends'
    /// news, the month's discoveries and the awards.
    private static var newsAgenda: NewsAgenda {
        NewsAgenda(
            released: NewsFeedLayout.released(
                releases: UpcomingRelease.releasedPreviews.map(siteRelease), narrator: [.preview], format: nil
            ),
            events: FeedEvent.previews + FeedEvent.sameStartPreviews,
            liked: Showcase.newsLiked,
            upcoming: ReleaseCalendar(releases: UpcomingRelease.previews.map(siteRelease), now: .now).dated,
            suggestions: MonthlyDiscoveries.preview.suggestions,
            awards: AwardSection.previews.map { section in
                AwardSection(genre: section.genre, winners: section.winners.map { winner in
                    var winner = winner
                    let slug = winner.release.title == "La Maison vide" ? "maison-vide" : "buffalo-hunter"
                    winner.release.coverURL = Showcase.cover(slug)
                    return winner
                })
            }
        )
    }

    /// Découvrir for a reader who hearted no author and no narrator yet: the
    /// friends' favourites alone over the two cards that offer whom to.
    private static var newsAgendaWithoutFavorites: NewsAgenda {
        NewsAgenda(released: [], events: [], liked: Showcase.newsLiked, upcoming: [], suggestions: [], awards: [])
    }

    /// "Sorties à venir" holding one card, a followed saga's next volume as a
    /// recording, twelve days ahead: the card a volume the reader keeps by its
    /// saga draws, with no "+ Ajouter".
    private static var seriesHeadline: NewsAgenda {
        let day = Calendar.current.date(byAdding: .day, value: 12, to: .now)!
        let iso = day.formatted(.iso8601.year().month().day())
        let release = UpcomingRelease(
            id: "saga~dungeon-crawler-carl~6", source: .saga, format: .audiobook,
            title: Showcase.local("Dungeon Crawler Carl, tome 6", "The Butcher's Masquerade"),
            authors: ["Matt Dinniman"], date: iso, coverURL: Showcase.cover("dcc-06"),
            seriesName: "Dungeon Crawler Carl", volume: 6, author: nil, sagaRating: nil, sagaFavorite: true,
            announcer: "Audible"
        )
        return NewsAgenda(
            days: [], today: .now, headlines: [], prizes: [],
            shelves: NewsShelves(
                upcoming: [NewsShelfItem(card: .upcoming(release), caption: String(localized: "Tome 6"))],
                activity: [], liked: [], series: [], authors: [], narrators: [], wishes: []
            ),
            hasFriends: true
        )
    }

    /// The fixtures' Berserk, a manga, turned into the Three-Body trilogy for
    /// the site, on the showcase's own covers.
    private static func siteRelease(_ release: UpcomingRelease) -> UpcomingRelease {
        guard release.seriesName == "Berserk" else { return release }
        let second = release.volume == 42
        let series = Showcase.local("Le Problème à trois corps", "The Three-Body Problem")
        return UpcomingRelease(
            id: release.id.replacingOccurrences(of: "berserk", with: "trois-corps"),
            source: release.source, format: .book,
            title: second
                ? Showcase.local("La Forêt sombre", "The Dark Forest")
                : Showcase.local("La Mort immortelle", "Death's End"),
            authors: ["Liu Cixin"], date: release.date,
            coverURL: Showcase.cover(second ? "foret-sombre" : "mort-immortelle"),
            seriesName: series, volume: second ? 2 : 3, author: release.author,
            sagaRating: release.sagaRating, sagaFavorite: release.sagaFavorite,
            announcer: release.announcer == nil ? nil : Showcase.local("Actes Sud", "Tor Books")
        )
    }

    /// A wishlist full enough to read as one, on the showcase's own covers.
    private static let wishlist: Wishlist = {
        // What the list's genre pills offer.
        let genres: [String: BookGenre] = [
            "hyperion": .scienceFiction, "nom-du-vent": .fantasy, "horde-du-contrevent": .fantasy,
            "murderbot": .scienceFiction, "foret-sombre": .scienceFiction, "leviathan": .scienceFiction,
            "main-gauche-nuit": .scienceFiction, "depossedes": .scienceFiction, "fondation": .scienceFiction,
            "rama": .scienceFiction, "ender": .scienceFiction, "one-piece-114": .adventure,
            "frieren-15": .fantasy, "golden-son": .scienceFiction, "morning-star": .scienceFiction,
            "mort-immortelle": .scienceFiction, "dcc-06": .fantasy, "projet-derniere-chance": .scienceFiction,
            "station-eleven": .literaryFiction, "silo": .scienceFiction,
        ]
        func wish(
            _ slug: String, _ title: String, _ author: String, _ origin: Wish.Origin,
            _ label: String? = nil, days: Double
        ) -> Wish {
            var wish = Wish(
                id: slug, title: title, authors: [author], format: .book, language: Showcase.language,
                seriesName: nil, volume: nil, coverURL: Showcase.cover(slug), isbn13: nil,
                origin: origin, originLabel: label, friendId: label, wishedAt: Showcase.daysAgo(days)
            )
            wish.genre = genres[slug]
            // Two screenshots shared from TikTok, and a page from anywhere else.
            if origin == .scan { wish.sharedOn = label == nil ? .other : .tiktok }
            return wish
        }
        func awaited(
            _ slug: String, _ title: String, _ author: String, _ format: ReleaseFormat,
            _ state: AwaitedState, _ date: String?, seen: Double? = nil, scanned: Bool = false,
            friend: String? = nil, origin: Wish.Origin? = nil, added: Double = 40
        ) -> AwaitedEdition {
            var edition = AwaitedEdition(
                id: slug, format: format, state: state, title: title, originalTitle: title,
                originalLanguage: .en, authors: [author], date: date, coverURL: Showcase.cover(slug),
                storeURL: nil, awaitedAt: Showcase.daysAgo(added), bookId: scanned ? nil : slug, ownerId: "me"
            )
            edition.recommendedBy = friend
            edition.seenAt = seen.map(Showcase.daysAgo)
            if state == .available { edition.availableSince = seen.map(Showcase.daysAgo) ?? edition.awaitedAt }
            edition.origin = origin
            edition.release.genre = genres[slug]
            return edition
        }
        func local(_ french: String, _ english: String) -> String { Showcase.local(french, english) }
        return Wishlist(
            wishes: [
                wish("hyperion", local("Hypérion", "Hyperion"), "Dan Simmons", .friend, local("Camille", "Chloe"), days: 1),
                wish("nom-du-vent", local("Le Nom du vent", "The Name of the Wind"), "Patrick Rothfuss", .friend, local("Hugo", "Jack"), days: 2),
                wish("horde-du-contrevent", local("La Horde du Contrevent", "The Wind Chasers"), "Alain Damasio", .friend, local("Léa", "Emma"), days: 3),
                wish("murderbot", local("Journal d'un AssaSynth", "All Systems Red"), "Martha Wells", .friend, local("Camille", "Chloe"), days: 4),
                wish("foret-sombre", local("La Forêt sombre", "The Dark Forest"), "Liu Cixin", .discovery, days: 5),
                wish("leviathan", local("L'Éveil du Léviathan", "Leviathan Wakes"), "James S. A. Corey", .award, "Hugo 2012", days: 6),
                wish("main-gauche-nuit", local("La Main gauche de la nuit", "The Left Hand of Darkness"), "Ursula K. Le Guin", .award, "Nebula 1970", days: 7),
                wish("depossedes", local("Les Dépossédés", "The Dispossessed"), "Ursula K. Le Guin", .author, days: 8),
                wish("fondation", local("Fondation", "Foundation"), "Isaac Asimov", .scan, "@lecturesdelea", days: 1.5),
                wish("rama", local("Rendez-vous avec Rama", "Rendezvous with Rama"), "Arthur C. Clarke", .scan, "@lecturesdelea", days: 10),
                wish("ender", local("La Stratégie Ender", "Ender's Game"), "Orson Scott Card", .scan, days: 11),
                wish("silo", "Silo", "Hugh Howey", .goodreads, days: 12),
            ],
            awaited: [
                awaited("one-piece-114", local("One Piece, tome 114", "One Piece, Vol. 114"), "Eiichiro Oda", .book, .announced, dayFromNow(9)),
                awaited("frieren-15", local("Frieren, tome 15", "Frieren, Vol. 15"), "Kanehito Yamada", .book, .announced, dayFromNow(23)),
                awaited("golden-son", "Golden Son", "Pierce Brown", .audiobook, .available, dayFromNow(-6), seen: 0.5),
                awaited("morning-star", "Morning Star", "Pierce Brown", .audiobook, .available, dayFromNow(-20), seen: 20),
                awaited("mort-immortelle", local("La Mort immortelle", "Death's End"), "Liu Cixin", .audiobook, .unannounced, nil, scanned: true, origin: .discovery, added: 0.1),
                awaited("dcc-06", local("Dungeon Crawler Carl, tome 6", "The Butcher's Masquerade"), "Matt Dinniman", .audiobook, .unannounced, nil, added: 3.5),
                awaited("projet-derniere-chance", local("Projet Dernière Chance", "Project Hail Mary"), "Andy Weir", .audiobook, .unannounced, nil, scanned: true),
                awaited("station-eleven", "Station Eleven", "Emily St. John Mandel", .audiobook, .unannounced, nil, friend: local("Camille", "Chloe")),
            ]
        )
    }()

    private static func dayFromNow(_ days: Int) -> String {
        let date = Calendar.current.date(byAdding: .day, value: days, to: .now) ?? .now
        return date.formatted(.iso8601.year().month().day())
    }

    private static let shelfBooks: [DetectedBook] = {
        let fr = Showcase.language == .fr
        let rows: [(String?, [String], String?, Int?, Bool)] = [
            ("Dune", ["Frank Herbert"], "Dune", 1, false),
            (fr ? "Le Messie de Dune" : "Dune Messiah", ["Frank Herbert"], "Dune", 2, false),
            (fr ? "Fondation" : "Foundation", ["Isaac Asimov"], nil, nil, true),
            (nil, [], nil, nil, false),
            (fr ? "L'Étranger" : "The Stranger", ["Albert Camus"], nil, nil, false),
        ]
        return rows.enumerated().map { index, row in
            DetectedBook(
                id: index, title: row.0, authors: row.1, publisher: nil, language: nil,
                format: nil, seriesName: row.2, volume: row.3, box: shelfBox(index), owned: row.4,
                // The checklist draws each named book by its cover, as the server finds it.
                coverURL: row.0 == nil ? nil : Showcase.cover(shelfSlugs[index])
            )
        }
    }()

    /// Where the export row of the settings stands, by the screen's name.
    private var exportState: LibraryExportState {
        switch name {
        case "settings-exporting": .preparing
        case "settings-export-failed": .failed
        case "settings-export-empty": .empty
        default: .ready
        }
    }

    var body: some View {
        page.defaultScrollAnchor(Self.anchor)
    }

    /// The review's saga, after
    /// `-showcase-review cataloguing|held|held-edition|held-kindle|held-reading|held-wanted|later|shared|wanted`:
    /// its catalogue being built, a book the reader holds already (another
    /// edition, the very one by its ISBN, on their Kindle, under way, or read
    /// with its recording wished for), a later volume scanned, or a screenshot
    /// shared from TikTok, its poster offered as the recommender, or a book
    /// whose recording is on the wishlist already.
    private static var reviewState: String? {
        let arguments = ProcessInfo.processInfo.arguments
        guard let index = arguments.firstIndex(of: "-showcase-review"), index + 1 < arguments.count
        else { return nil }
        return arguments[index + 1]
    }

    /// Where a long page opens, after `-showcase-anchor top|center|bottom`:
    /// three captures of one page, stitched into the board's full-length artboard.
    /// A number between 0 and 1 opens it that far down, for an App Store panel.
    private static var anchor: UnitPoint? {
        guard let anchor = ShowcaseDevice.anchor else { return nil }
        switch anchor {
        case "center": return .center
        case "bottom": return .bottom
        case let value: return Double(value).map { UnitPoint(x: 0.5, y: $0) } ?? .top
        }
    }

    /// Two Audible titles, one already on the shelf, as the page's preview has them.
    nonisolated static let audibleBooks = [
        ImportableBook(
            asin: "B002V1OF70", title: "Le Nom du vent", authors: ["Patrick Rothfuss"],
            narrators: ["Bernard Gabay"], durationMinutes: 1770, coverURL: nil,
            seriesName: "Chronique du tueur de roi", volume: 1, status: .read, finishedAt: nil,
            alreadyInLibrary: false
        ),
        ImportableBook(
            asin: "B00X57B4KE", title: "La Peur du sage", authors: ["Patrick Rothfuss"],
            narrators: ["Bernard Gabay"], durationMinutes: 2460, coverURL: nil,
            seriesName: "Chronique du tueur de roi", volume: 2, status: .toRead, finishedAt: nil,
            alreadyInLibrary: true
        ),
    ]

    /// A friend's hearted book, held by the reader or not, their avatar a hero's.
    private static func friendBook(owned: Bool) -> FriendBook {
        var entry = FriendBook.preview
        entry.book.coverURL = Showcase.cover("nom-du-vent")
        entry.inLibrary = owned
        entry.ownerAvatarHero = AvatarHero.alice.graphQLName
        return entry
    }

    /// The saga of the friend's book: its catalogue, with the book and the
    /// showcase's own later volumes of it in place.
    private static func friendSaga(of book: Book) -> [SeriesStripItem] {
        let held = [book] + Showcase.shelved.filter { volume in
            volume.authors == book.authors && (volume.series?.volume ?? 1) > (book.series?.volume ?? 1)
        }
        .sorted { ($0.series?.volume ?? 0) < ($1.series?.volume ?? 0) }
        return FriendBookViewModel.sagaRow(
            of: book,
            in: FriendSagaShelf(
                volumes: held,
                spine: book.series.flatMap { Showcase.seriesScreen(id: $0.id).series?.spine } ?? FriendBook.previewSpine
            )
        )
    }

    @ViewBuilder private var page: some View {
        switch name {
        case "goodreads":
            GoodreadsPreviewPage(preview: .preview, choices: $choices) { _ in }
        case "goodreads-same-book":
            NavigationStack {
                GoodreadsBooksPage(preview: .preview, choices: $choices, filter: .all, onDecide: { _ in })
            }
            .sheet(isPresented: .constant(true)) {
                GoodreadsSameBookSheet(row: GoodreadsPreview.preview.uncertainRows[0], onSame: {}, onDifferent: {})
            }
        case "goodreads-progress":
            NavigationStack {
                GoodreadsProgressPage(
                    covers: GoodreadsPreview.preview.newRows.prefix(5).map(\.cover),
                    done: 640, total: 1424, progress: 0.45, onClose: {}
                )
            }
        case "goodreads-not-goodreads", "goodreads-empty":
            NavigationStack {
                Group {
                    if name == "goodreads-empty" {
                        EmptyState(
                            systemImage: "book",
                            title: "Aucun livre dans ce fichier",
                            message: "Vérifiez que vous étiez connecté au bon compte Goodreads au moment de l'export.",
                            primary: EmptyState.Action("Choisir un autre fichier") {}
                        )
                    } else {
                        EmptyState(
                            systemImage: "doc.questionmark",
                            title: "Ce fichier ne vient pas de Goodreads",
                            message: "Choisissez le fichier goodreads_library_export.csv préparé par Goodreads.",
                            primary: EmptyState.Action("Choisir un autre fichier") {}
                        )
                    }
                }
                .navigationTitle("Goodreads")
                .navigationBarTitleDisplayMode(.inline)
            }
        case "goodreads-explain":
            NavigationStack { GoodreadsExplainPage(onChooseFile: {}, onOpenGoodreads: {}) }
        case "goodreads-reading":
            GoodreadsReadingPage(lines: GoodreadsReadingPage.lines(found: .preview, reading: false))
        case "goodreads-books":
            NavigationStack {
                GoodreadsBooksPage(preview: .preview, choices: $choices, filter: .all, onDecide: { _ in })
            }
        case "subscription-trial", "subscription-lapsed":
            SubscriptionWallPage(
                kind: name == "subscription-trial" ? .trial : .lapsed,
                offers: Showcase.offers, savings: 0.42,
                onBuy: { _ in }, onRestore: {}, onAccount: {}
            )
            .background { CoverVeil(covering: true) }
            // Dark in both schemes: the showcase draws what the app draws dark.
            .environment(\.colorScheme, .dark)
        case "premium", "premium-spent", "premium-member", "premium-member-store":
            // The member screens are the same sheet: `Showcase.entitlement` answers Premium.
            PremiumSheet(trigger: name == "premium-spent" ? .scanAllowanceSpent : .discover)
                .environment(subscriptions)
                // Dark in both schemes: the showcase draws what the app draws dark.
                .environment(\.colorScheme, .dark)
        case "libraries", "libraries-all":
            LibrariesOfferPage(
                connectsAudible: .constant(name == "libraries-all"),
                connectsKindle: .constant(name == "libraries-all"),
                importsGoodreads: .constant(name == "libraries-all"),
                marketplace: .constant(.fr),
                onConnect: {},
                onSkip: {}
            )
        case "onboarding-audible", "onboarding-kindle", "onboarding-goodreads":
            // The onboarding's step for one library, before its sign-in.
            let library = OnboardingLibrary(rawValue: String(name.dropFirst("onboarding-".count))) ?? .audible
            let number = (OnboardingLibrary.allCases.firstIndex(of: library) ?? 0) + 1
            LibraryStepPage(
                library: library, number: number, count: 3,
                next: OnboardingLibrary.allCases.dropFirst(number).first,
                onPrimary: {}, onSecondary: {}
            )
            .background { CoverVeil(covering: true) }
            // Dark in both schemes: the showcase draws what the app draws dark.
            .environment(\.colorScheme, .dark)
        case "onboarding-audible-connected", "onboarding-audible-failed":
            LibraryStepPage(
                library: .audible, number: 1, count: 3,
                phase: name.hasSuffix("connected") ? .connected : .failed, next: .kindle,
                onPrimary: {}, onSecondary: {}
            )
            .background { CoverVeil(covering: true) }
            // Dark in both schemes: the showcase draws what the app draws dark.
            .environment(\.colorScheme, .dark)
        case "onboarding-amazon":
            // Amazon's sheet over the Audible step, its page left blank: the
            // showcase never reaches Amazon.
            LibraryStepPage(library: .audible, number: 1, count: 3, next: .kindle, onPrimary: {}, onSecondary: {})
                .background { CoverVeil(covering: true) }
                // Dark in both schemes: the showcase draws what the app draws dark.
                .environment(\.colorScheme, .dark)
                .sheet(isPresented: .constant(true)) {
                    AmazonSignInSheet(
                        login: AmazonLogin(url: "about:blank", redirectURL: "about:blank", cookies: []),
                        onCode: { _ in }, onCancel: {},
                        source: .audible, subtitle: "sur amazon.fr · étape 1 sur 3"
                    )
                    // Dark in both schemes: the showcase draws what the app draws dark.
                    .environment(\.colorScheme, .dark)
                }
        case "player-queue":
            // The queue pulled up, as the reader orders it by its grips.
            ShowcasePlayer(queue: ListeningQueueEntry.previews)
        case "player-sleep":
            PlayerPage(item: .preview.withSleep(20)) { _ in }
                // Dark in both schemes: the showcase draws what the app draws dark.
                .environment(\.colorScheme, .dark)
        case "settings", "settings-blocked", "settings-not-asked", "settings-free", "settings-audible-only", "settings-exporting", "settings-export-failed",
            "settings-export-empty":
            // A subscriber's settings: behind the wall, every reader is one
            // (`settings-free` draws a lapsed one, the Premium mark gone).
            NavigationStack {
                SettingsHomePage(
                    firstName: "Thibaut", avatar: .hero(.carl),
                    profileSubtitle: "lecteur@example.com", isPremium: name != "settings-free",
                    notifications: name == "settings-blocked" ? .blocked
                        : name == "settings-not-asked" ? .notAsked : .allowed,
                    audibleOnly: name == "settings-audible-only",
                    appearance: appearance,
                    export: exportState,
                    appVersion: "1.4", buildNumber: "212"
                ) { if case let .setAppearance(choice) = $0 { appearance = choice } }
            }
        case "grid-size":
            // `-- -cover-grid-size small|large|extraLarge` draws any screen at another size.
            NavigationStack { CoverGridSizeScreen(client: .preview) }
        case "changelog":
            // Réglages → Version et nouveautés, from the preview notes.
            NavigationStack {
                ChangelogPage(entries: ChangelogEntry.previews, isLoading: false, errorMessage: nil) {}
            }
        case "avatar-picker":
            Color.clear.sheet(isPresented: .constant(true)) {
                AvatarPickerSheet(current: .hero(.carl), firstName: "Thibaut") { _ in }
            }
        case "profile", "profile-free":
            // The account page, its subscription row a subscriber's or, for
            // `profile-free`, a lapsed reader's.
            NavigationStack {
                ProfileSettingsPage(
                    firstName: "Thibaut", avatar: .hero(.carl), isSavingAvatar: false,
                    isPremium: name != "profile-free", displayName: "Thibaut Mottet",
                    shortUid: "a1b2c3d4", isDeletingAccount: false, errorMessage: nil
                ) { _ in }
            }
        case "notifications", "notifications-blocked", "notifications-not-asked":
            // The notifications page, every alert on, once the phone has
            // refused them, or before iOS ever asked.
            NavigationStack {
                NotificationSettingsPage(
                    settings: name == "notifications"
                        ? NotificationSettings(enabled: Set(AlertKind.allCases), deviceCount: 1) : .preview,
                    permission: name == "notifications-blocked" ? .blocked
                        : name == "notifications-not-asked" ? .notAsked : .allowed,
                    errorMessage: nil, saving: false
                ) { _ in }
            }
        case "preparation":
            // The end of an onboarding that started a Goodreads import, as
            // `LibraryPreparationView` lays it out, its lines at a fixed point.
            ZStack {
                CoverWall()
                CoverVeil(covering: true)
                VStack(spacing: 0) {
                    Text("Préparation de votre bibliothèque")
                        .font(.headline)
                        .padding(.bottom, 20)
                    PreparationChecklist(lines: [
                        PreparationLine(id: "profile", label: "Votre profil", state: .done),
                        PreparationLine(id: "audible", label: "Votre bibliothèque Audible", state: .done),
                        PreparationLine(
                            id: "goodreads", label: "Votre bibliothèque Goodreads", state: .working,
                            detail: String(localized: "\(640) couvertures sur \(1424)")
                        ),
                        PreparationLine(id: "home", label: "Votre accueil", state: .waiting),
                    ])
                }
                .padding(.horizontal, 20)
            }
            // Dark in both schemes: the showcase draws what the app draws dark.
            .environment(\.colorScheme, .dark)
        case "kindle":
            NavigationStack { KindleConnectPage(marketplace: .constant(.fr), isWorking: false, onConnect: {}) }
        case "audible":
            NavigationStack { AudibleConnectPage(marketplace: .constant(.fr), isWorking: false, onConnect: {}) }
        case "kindle-library":
            NavigationStack {
                KindleLibraryPage(
                    books: ImportableKindleBook.previews, isLoading: false, isImporting: false,
                    selectedCount: 2, canImport: true, isSelected: { !$0.alreadyInLibrary },
                    isHidden: { $0.status == .read }, sharesNothing: false,
                    onToggle: { _ in }, onToggleHidden: { _ in }, onShareNothing: { _ in },
                    onSelectAll: {}, onDeselectAll: {}, onImport: {}
                )
            }
        case "audible-library":
            NavigationStack {
                AudibleLibraryPage(
                    books: Self.audibleBooks, isLoading: false, isImporting: false,
                    selectedCount: 1, canImport: true, isSelected: { !$0.alreadyInLibrary },
                    isHidden: { $0.status == .read }, sharesNothing: false,
                    onToggle: { _ in }, onToggleHidden: { _ in }, onShareNothing: { _ in },
                    onSelectAll: {}, onDeselectAll: {}, onImport: {}
                )
            }
        case "kindle-source":
            NavigationStack {
                KindleSourcePage(
                    account: .preview, totalCount: 1424, catalogedCount: 1203, isLoading: false,
                    isSyncing: false, lastSyncOutcome: SyncOutcome(imported: 1, updated: 2),
                    onAutoSyncChange: { _ in }, onSyncNow: {}, onPickBooks: {}, onReconnect: {},
                    onDisconnect: {}
                )
            }
        case "audible-source":
            NavigationStack {
                AudibleSourcePage(
                    account: AudibleAccount(
                        marketplace: .fr, connectedAt: Date().addingTimeInterval(-86400 * 40),
                        lastImportedAt: Date().addingTimeInterval(-86400 * 2), autoSync: true
                    ),
                    totalCount: 128, catalogedCount: 124, isLoading: false, isSyncing: false,
                    lastSyncOutcome: SyncOutcome(imported: 2, updated: 1),
                    onAutoSyncChange: { _ in }, onSyncNow: {}, onPickBooks: {}, onDisconnect: {}
                )
            }
        case "review":
            NavigationStack {
                ScanReviewPage(
                    draft: Self.reviewState == "later" ? ReviewShowcase.later
                        : Self.reviewState == "shared" ? ReviewShowcase.shared : ReviewShowcase.scanned,
                    ownedCopy: ReviewShowcase.copy(Self.reviewState),
                    isSaving: false, awaitable: [.audiobook],
                    wanted: Self.reviewState == "wanted" || Self.reviewState == "held-wanted"
                        ? [.wish(ReviewShowcase.wish)] : [],
                    // While the catalogue is built, the scanned book and covers waiting.
                    sagaVolumes: Self.reviewState == "cataloguing" ? [] : ReviewShowcase.volumes,
                    isCataloguingSaga: Self.reviewState == "cataloguing"
                ) { action in
                    await ReviewShowcase.perform(action) {
                        reviewVolume = ScanVolumeSession(
                            lacking: $0, of: ReviewShowcase.scanned,
                            client: ReviewShowcase.client, discover: ReviewShowcase.discover
                        )
                    }
                }
                .pushesDetail(item: $reviewVolume) { volume in
                    ScanVolumeScreen(volume: volume) { action, model, open in
                        if case let .languageOrFormatChanged(language, _) = action {
                            await model.loadSagaVolumes(language: language)
                        } else {
                            await ReviewShowcase.perform(action, open: open)
                        }
                    }
                }
            }
        // The first-time bubbles, on their pages.
        case let tip where ShowcaseTips.names.contains(tip):
            inTab(tip == "tip-statistics" ? .home : .library) { ShowcaseTips(name: tip) }
        // Dungeon Crawler Carl, a cover that carries the page.
        // The App Store preview's scenes: the real screens, on the showcase.
        case "demo-book":
            inTab(.library) { NavigationStack { BookScreen(bookId: "dungeon-crawler-carl-5") } }
        case "demo-series":
            inTab(.library) { NavigationStack { SeriesScreen(seriesId: "dungeon-crawler-carl") } }
        case "book":
            NavigationStack { BookPage(previewing: Showcase.book(id: "dungeon-crawler-carl-1") ?? .preview) }
        // "Partager avec un ami": the paper plane on a book read, the picker,
        // the send said, and the friends under the stars of a reading done.
        case "recommend-book", "recommend-book-sent":
            inTab(.library) { NavigationStack {
                BookPage(previewing: Showcase.featured, recommends: true, hasRecommended: name == "recommend-book-sent")
            } }
        // What friends said of a book the reader keeps, at the foot of its
        // page: open it with -showcase-anchor bottom.
        case "book-friend-comments":
            inTab(.library) { NavigationStack { BookPage(previewing: Showcase.featured, friendOpinions: .preview) } }
        // A book given to the reader: the gift among the comments, and its sheet.
        case "book-gift", "gift-sheet", "gift-sheet-filled":
            let gift = BookGift(giverName: "Camille", message: "Joyeux anniversaire ! Tu me diras si la fin te plaît.")
            let book = {
                var book = Showcase.featured
                book.gift = gift
                return book
            }()
            inTab(.library) { NavigationStack { BookPage(previewing: book) } }
                .sheet(isPresented: .constant(name != "book-gift")) {
                    GiftSheet(current: name == "gift-sheet-filled" ? gift : nil) { _ in nil }
                        // A batch goes from one to the other: a new form each time.
                        .id(name)
                }
        // Who recommended a book, asked with the people already named under the field.
        case "recommendation-sheet", "recommendation-sheet-filled":
            let recommendation = BookRecommendation(recommenderName: "Camille", comment: "Lis-le cet été, d'une traite.")
            inTab(.library) { NavigationStack { BookPage(previewing: Showcase.featured) } }
                .sheet(isPresented: .constant(true)) {
                    RecommendationSheet(current: name == "recommendation-sheet-filled" ? recommendation : nil) { _ in nil }
                        // A batch goes from one to the other: a new form each time.
                        .id(name)
                }
        case "recommend-sheet", "recommend-sent":
            inTab(.library) { NavigationStack { BookPage(previewing: Showcase.featured, recommends: true) } }
                .sheet(isPresented: .constant(true)) {
                    let friends = Showcase.friendsWithAvatars
                    RecommendToFriendSheet(
                        book: Showcase.featured, friends: friends,
                        alreadySent: Set(friends.suffix(1).map(\.id)),
                        onSend: { _ in true }, onClose: {},
                        shownSent: name == "recommend-sent" ? Array(friends.prefix(1)) : nil,
                        shownPicked: Array(friends.prefix(1).map(\.id))
                    )
                }
        case "data-report", "data-report-other", "data-report-sent":
            // « Signaler une erreur » over the book page it was asked from.
            inTab(.library) { NavigationStack { BookPage(previewing: Showcase.featured) } }
                .sheet(isPresented: .constant(true)) {
                    DataReportSheet(
                        shownProblem: name == "data-report-other" ? .other : .missingSeries,
                        shownSent: name == "data-report-sent"
                    ) { _, _ in }
                    // A new state each screen: a link switching screens keeps the sheet.
                    .id(name)
                }
        case "recommend-finished":
            inTab(.home) { Color(.systemGroupedBackground) }
                .sheet(isPresented: .constant(true)) {
                    FinishedBookSheet(
                        book: Showcase.featured, loadFriends: { Showcase.friendsWithAvatars },
                        onDone: { _, _ in }, onCancel: {}
                    )
                }
        case "friend-book-recommended":
            inTab(.home) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendBookPage(
                        entry: Self.friendBook(owned: false), friendId: "camille",
                        friendName: Showcase.local("Camille", "Chloe"), added: nil, awaited: [],
                        formats: [.book, .audiobook], isRecommended: true
                    ) { _ in }
                }
            } }
        case "friend-book-comments":
            // A friend's book with the conversation at its foot: open it with
            // -showcase-anchor bottom.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendBookPage(
                        entry: Self.friendBook(owned: true), friendId: "camille",
                        friendName: Showcase.local("Camille", "Chloe"), added: nil, awaited: [],
                        formats: [.book, .audiobook], opinions: .friendBookPreview
                    ) { _ in }
                }
            } }
        case "friend-book", "friend-book-unowned":
            // Pushed over the Amis tab, as the app opens it: a back button.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    let entry = Self.friendBook(owned: name == "friend-book")
                    FriendBookPage(
                        entry: entry, friendId: "camille",
                        friendName: Showcase.local("Camille", "Chloe"), added: nil, awaited: [],
                        formats: [.book, .audiobook],
                        sagaVolumes: Self.friendSaga(of: entry.book)
                    ) { _ in }
                }
            } }
        case "author-work":
            // Pushed over the author's page, as the app opens it: a back button.
            inTab(.library) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    AuthorWorkScreen(
                        work: AuthorWork(
                            title: AuthorWork.preview.title, publishedIn: 2021,
                            coverURL: Showcase.cover("diable-eau-sombre"), language: .fr
                        ),
                        item: .authorWork(authorKey: "stuart-turton", title: AuthorWork.preview.title),
                        author: "Stuart Turton",
                        client: Self.authorWorkClient,
                        coverClient: .preview
                    )
                    .environment(\.detailClosing, .pushed)
                }
            } }
        case "author-work-recording":
            // As Accueil opens it: a recording to come, preordered from Audible.
            inTab(.home) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    AuthorWorkScreen(
                        work: .recordingPreview,
                        item: .authorWork(
                            authorKey: "dan-simmons", title: AuthorWork.recordingPreview.title, format: .audiobook
                        ),
                        author: "Dan Simmons",
                        client: Self.authorWorkClient,
                        coverClient: .preview
                    )
                    .environment(\.detailClosing, .pushed)
                }
            } }
        case "annex-volume":
            NavigationStack {
                AnnexVolumePage(
                    annex: AnnexVolume(
                        volume: Volume(number: nil, title: "Le Fils de l'aube", publishedIn: 2023, kind: .prequel),
                        title: "Le Fils de l'aube", coverURL: nil, author: "Pierce Brown",
                        format: .book
                    )
                ) { _, _, _ in }
            }
        case "narrated-recording":
            NavigationStack {
                NarratedRecordingPage(card: .released(.narrator(.preview, day: .now)), news: .preview) { _ in }
            }
        case "reading-progress":
            Color.clear.sheet(isPresented: .constant(true)) {
                ReadingProgressSheet(current: 214, pageCount: 662) { _, _ in nil }
            }
        // The save never answers: a key then « Enregistrer » shows the
        // working ring in the bar.
        case "reading-progress-saving":
            Color.clear.sheet(isPresented: .constant(true)) {
                ReadingProgressSheet(current: 214, pageCount: 662) { _, _ in
                    try? await Task.sleep(for: .seconds(3600))
                    return nil
                }
            }
        // The add sheet behind the tab bar's scan button, over a black page.
        case "add-sheet":
            Color.black.ignoresSafeArea().sheet(isPresented: .constant(true)) {
                AddBookSheet(searchTitle: { _ in [] }) { _ in }
            }
        case "title-searching":
            Color.black.ignoresSafeArea().sheet(isPresented: .constant(true)) {
                AddBookSheet.previewSearching(for: "Dune")
            }
        case "scan-analyzing", "shelf-detecting":
            NavigationStack {
                ScanAnalyzingPage(subject: name == "scan-analyzing" ? .cover : .shelf)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) {}
                        }
                    }
            }
        case "scan-no-result":
            ScanNoResultPage(onRetake: {}, onTypeTitle: {})
        case "scan-failed":
            ScanFailedPage(reason: "La requête a expiré.", onRetry: {}, onRetake: {})
        case "placeholder-covers":
            ShowcasePlaceholderCovers()
        case "shelf-checklist-hard":
            NavigationStack {
                ShelfChecklistPage(
                    photo: ShelfImportFixtures.photo, books: ShowcasePlaceholderCovers.shelfBooks,
                    ticked: ShelfImportFixtures.ticked, sharesNothing: false, crop: ShelfImportFixtures.crop(of:)
                ) { _ in }
            }
        case "shelf-checklist":
            NavigationStack {
                ShelfChecklistPage(
                    photo: ShelfImportFixtures.photo, books: ShelfImportFixtures.books,
                    ticked: ShelfImportFixtures.ticked, sharesNothing: false, crop: ShelfImportFixtures.crop(of:)
                ) { _ in }
            }
        // A shelf book the AI import has not described yet.
        case "book-awaiting":
            NavigationStack {
                BookPage(previewing: Book(
                    id: "showcase-awaiting", title: "Morning Star", authors: ["Pierce Brown"],
                    series: SeriesMembership(id: "", name: "Red Rising", volume: 3, kind: .main),
                    status: .toRead, awaitingDescription: true
                ), completion: .describing)
            }
        case "site-book":
            inTab(.library) { NavigationStack { BookPage(previewing: Showcase.featured) } }
        case "series":
            let screen = SeriesFixtures.screen
            inTab(.library) { NavigationStack {
                SeriesPage(
                    series: screen.series, owned: screen.owned, opinion: screen.opinion,
                    isLoading: false, errorMessage: nil, language: Showcase.language, friend: nil,
                    isFollowed: true, addingTitle: nil,
                    releases: Showcase.sagaReleases(seriesId: SeriesFixtures.followed[0].seriesId),
                    takenFormat: .book, announcedVolume: { _ in nil }
                ) { _ in }
            } }
        case "announced-volume-out-audio":
            // A recording out that the reader lacks: "Commander" on Audible.
            inTab(.library) { NavigationStack {
                UnownedBookPage(
                    book: AwaitedEdition.preview.release.describedForPreview.book(id: "awaited-preview"),
                    releaseDate: Calendar.current.date(byAdding: .day, value: -3, to: .now)!
                        .formatted(.iso8601.year().month().day()),
                    isDescribing: false,
                    store: UnownedBookStore(url: URL(string: "https://www.audible.fr")!, seller: .audible),
                    isAlerted: false,
                    isAdded: false
                ) {}
            } }
        case "announced-by-publisher", "announced-by-publisher-long", "announced-by-platform":
            // To come and sold by neither Audible nor Amazon yet: the button
            // names the publisher or the platform, on one line whatever its
            // length.
            let isAudio = name == "announced-by-platform"
            let (seller, publisher) = switch name {
            case "announced-by-platform": ("Apple Books", "Lizzie")
            case "announced-by-publisher-long": ("Au diable vauvert", "Au diable vauvert")
            default: ("Bragelonne", "Bragelonne")
            }
            let release = {
                var release = Self.awaitedRecording(daysAway: 15, isSold: false).release.describedForPreview
                release.format = isAudio ? .audiobook : .book
                release.releaseFormat = isAudio ? .audiobook : .book
                release.synopsis = "Sur la dernière île habitée du monde, un meurtre réveille le brouillard qui a emporté tout le reste."
                release.genre = .crime
                if !isAudio {
                    release.narrators = []
                    release.durationMinutes = nil
                }
                release.publisher = publisher
                release.seller = Release.Seller(name: seller, url: URL(string: "https://www.lizzie.audio")!)
                return release
            }()
            inTab(.library) { NavigationStack {
                UnownedBookPage(
                    book: release.book(id: "announced-by"), releaseDate: release.date, isDescribing: false,
                    store: release.store, isAlerted: true, onToggleBell: {}
                )
            } }
        case "announced-volume-out":
            // A volume out that the reader lacks, as its saga's row opens it:
            // the "+" offers it on the pile, read, wished for or awaited.
            if let row = Showcase.discovery(format: .book).rows.first(where: { !$0.recent.isEmpty }),
               let volume = row.recent.last {
                inTab(.library) { NavigationStack {
                    AnnouncedVolumeScreen(saga: row, volume: volume, linksToSaga: false)
                } }
            }
        case "series-undated":
            // The announced volume as the release watch keeps one with no date
            // yet: its cover and title in the edition, outside its releases.
            let screen = SeriesFixtures.screen
            let series = screen.series.map { series in
                var series = series
                series.spine = series.spine.map { volume in
                    guard let release = volume.releases.first, volume.number == series.spine.last?.number else { return volume }
                    var undated = volume
                    undated.releases = []
                    undated.editions = [VolumeEdition(
                        language: release.language, date: nil, title: release.title, coverURL: release.coverURL
                    )]
                    return undated
                }
                return series
            }
            inTab(.library) { NavigationStack {
                SeriesPage(
                    series: series, owned: screen.owned, opinion: screen.opinion,
                    isLoading: false, errorMessage: nil, language: Showcase.language, friend: nil,
                    isFollowed: true, addingTitle: nil, releases: nil,
                    takenFormat: .book, announcedVolume: { _ in nil }
                ) { _ in }
            } }
        case "series-not-heard":
            NavigationStack {
                SeriesPage(
                    series: nil, owned: [], opinion: nil, isLoading: false, errorMessage: nil,
                    language: .fr, friend: nil, isFollowed: true, addingTitle: nil, releases: nil,
                    takenFormat: .audiobook, announcedVolume: { _ in nil }, isHeardEdition: true, name: "Firefall"
                ) { _ in }
            }
        case "shelf":
            NavigationStack {
                ShelfChecklistPage(
                    photo: Self.shelfPhoto, books: Self.shelfBooks,
                    ticked: [0, 1, 4], sharesNothing: false, crop: { _ in nil }
                ) { _ in }
            }
        case "scan-review":
            scanReview
        // The App Store preview's opening scenes.
        case "demo-sync":
            ShowcaseDemoSync()
        case "demo-sync-done":
            ShowcaseDemoSync(settled: true)
        case "demo-scan":
            ShowcaseDemoScan(cover: Showcase.cover("dcc-06")) { scanReview }
        case "player":
            ShowcasePlayer()
        // "Livres", whole or opened from the pile.
        case "books":
            inTab(.library) { NavigationStack { BookShelfScreen(client: .preview) } }
        case "books-loved":
            inTab(.library) { NavigationStack { BookShelfScreen(shelf: .loved, client: .preview) } }
        // The library's foot, "À partager", then its sheet on each list.
        case "library-share":
            inTab(.library) { NavigationStack {
                LibraryShelvesPage(
                    shelves: Showcase.libraryShelves(view: ShelvesView()),
                    formats: Showcase.libraryShelves(view: ShelvesView()).formats,
                    selectedFormat: nil, isLoading: false, errorMessage: nil
                ) { _ in }
                .modifier(ShowcaseGenreEnd())
            } }
        case "share-lists", "share-lists-loved", "share-lists-year", "share-lists-empty":
            inTab(.library) { LibraryShelvesScreen(client: .preview) }
                .sheet(isPresented: .constant(true)) {
                    ShareListScreen(
                        list: name == "share-lists-loved" ? .loved : name == "share-lists-year" ? .readLastYear : .wishlist,
                        client: ShareListClient(
                            library: .preview,
                            wishlist: name == "share-lists-empty" ? .previewEmpty : .preview
                        )
                    )
                }
        case "books-pile":
            inTab(.library) { NavigationStack {
                BookShelfScreen(status: .toRead, client: .preview)
            } }
        // "Livres" as a genre tile opens it, and a genre with no book under a status.
        case "books-genre":
            inTab(.library) { NavigationStack {
                BookShelfScreen(view: ShelvesView(genre: .scienceFiction), client: .preview)
            } }
        case "books-genre-empty":
            inTab(.library) { NavigationStack {
                BookShelfScreen(view: ShelvesView(genre: .scienceFiction), status: .dropped, client: .preview)
            } }
        case "wishlist-books", "wishlist-undated", "wishlist-recommended":
            inTab(.library) { NavigationStack {
                ShowcaseWishlistBooks(
                    wishlist: Self.wishlist, order: name == "wishlist-recommended" ? .recommender : .added,
                    // Opened from "Pas encore sortis", its chip leading the pills.
                    availability: name == "wishlist-undated" ? .undated : nil
                )
            } }
        case "wish", "wish-discovery":
            // A cover of "Liste d'envies" opened: recommended by a friend, who
            // speaks under "Commentaires", or found in Découvrir.
            if let wish = Wish.previews.first(where: { ($0.recommendedBy == nil) == (name == "wish-discovery") }) {
                inTab(.library) { NavigationStack {
                    WishPage(
                        wish: wish, shown: wish.release.book(id: wish.id), store: nil, isDescribing: false,
                        showsClose: false, onAdd: { _, _ in }, onRemove: {}, recommenderAvatar: Self.camille.avatar
                    )
                } }
            }
        case "wishlist-series":
            inTab(.library) { NavigationStack {
                WishlistSeriesPage(
                    series: Self.wishlist.series, genres: Self.wishlist.genres,
                    formats: Self.wishlist.formats
                ) { _ in }
                // The bar `WishlistSeriesScreen` draws.
                .scrollAwayBar(String(localized: "Séries"), subtitle: String(localized: "Liste d'envies"))
            } }
        case "wishlist":
            inTab(.library) { NavigationStack {
                WishlistPage(
                    wishlist: Self.wishlist, genres: Self.wishlist.genres, isLoading: false,
                    errorMessage: nil, sharesGiftIdeas: true
                ) { _ in }
                // The bar `WishlistScreen` draws, not the system's.
                .scrollAwayBar(String(localized: "Liste d'envies"))
            } }
        case "statistics":
            inTab(.home) { NavigationStack {
                StatisticsPage(dashboard: Showcase.dashboard, years: Showcase.readingYears) { _ in }
            } }
        case "genres", "genres-first":
            inTab(.home) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    GenreInsightsPage(
                        insights: name == "genres" ? .preview : .firstBook,
                        books: name == "genres" ? Self.genreBooks : []
                    ) { _ in }
                    .modifier(ShowcaseGenreEnd())
                    .navigationTitle("Genres lus")
                    .scrollAwayBar(String(localized: "Genres lus"))
                    // Dark in both schemes: the bar over a page always dark.
                    .environment(\.colorScheme, .dark)
                    .immersiveNavigationBar()
                }
            } }
        case "genre", "genre-popular", "genre-pile":
            // Pushed from « Genres lus », as a genre to explore opens it:
            // everything, the popular books alone, a genre with no chart.
            inTab(.home) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    let genre: BookGenre = switch name {
                    case "genre": .scienceFiction
                    case "genre-popular": .fantasy
                    default: .adventure
                    }
                    GenrePage(genre: genre, content: Self.genreContent(genre), isLoading: false, errorMessage: nil) { _ in }
                        .scrollAwayBar(genre.label)
                        .modifier(ShowcaseGenreEnd())
                }
            } }
        case "friend-page", "friend-page-invite", "friend-page-invited", "friend-page-resend", "friend-page-year":
            // Pushed over the Amis tab, as the avatar's "Voir la fiche" opens it;
            // `friend-page-invite` asks to invite Margaux, `friend-page-invited`
            // shows her invited, `friend-page-resend` asks to send it to her
            // again, `friend-page-year` enlarges their last year (all with
            // -showcase-anchor bottom).
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    let people = FriendOfFriend.previews.map { person in
                        var person = person
                        if name == "friend-page-invited" || name == "friend-page-resend", person.id == "margaux" {
                            person.invited = true
                        }
                        return person
                    }
                    FriendDetailPage(
                        name: Self.camille.displayName, avatar: Self.camille.avatar, friend: Self.camille,
                        backdropURL: Showcase.readingYears.lazy.flatMap(\.books).compactMap(\.coverURL).first,
                        statistics: FriendStatistics(dashboard: Showcase.dashboard, years: Showcase.readingYears),
                        isLoading: false, errorMessage: nil, friendsOfFriend: people,
                        shownInviting: name == "friend-page-invite" || name == "friend-page-resend"
                            ? people.first { $0.id == "margaux" } : nil,
                        shownEnlargedYear: name == "friend-page-year" ? Showcase.readingYears.first?.year : nil
                    ) { _ in }
                }
            } }
        case "friend-pile":
            // Pushed over the Amis tab, as the friend's "Pile à lire" row opens it.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendLibraryScreen(friendId: Self.camille.userId, friendName: Self.camille.displayName, filter: .status(.toRead), opensPile: true)
                }
            } }
        case "friend-liked":
            // Pushed over the Amis tab, as the title of "Camille a aimé" opens it.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendLibraryScreen(friendId: Self.camille.userId, friendName: Self.camille.displayName, filter: .liked)
                }
            } }
        case "friend-loved":
            // Pushed over the Amis tab, as the friend's "Coups de cœur" row opens it.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendLibraryScreen(friendId: Self.camille.userId, friendName: Self.camille.displayName, filter: .loved)
                }
            } }
        case "friend-loved-empty":
            // A friend's "Coups de cœur" with no book: the empty state.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendLibraryScreen(
                        friendId: Self.camille.userId, friendName: Self.camille.displayName, filter: .loved,
                        client: Self.emptyFriendShelf
                    )
                }
            } }
        case "friend-series-empty":
            // A friend's "Séries" with no saga: the empty state.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendSeriesListScreen(friendId: "empty", friendName: Self.camille.displayName, client: Self.emptyFriendShelf)
                }
            } }
        case "series-empty":
            // The reader's own "Séries" with no saga: the empty state.
            inTab(.library) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    SeriesShelfScreen(client: Self.emptySeriesShelf)
                }
            } }
        case "set-aside-empty":
            inTab(.library) { NavigationStack {
                SetAsideSeriesPage(series: [], isLoading: false, onOpen: { _ in }, onFollow: { _ in })
            } }
        case "authors-empty":
            inTab(.library) { NavigationStack {
                PersonShelfPage<FollowedAuthor>(
                    title: "Auteurs",
                    failureTitle: "Auteurs indisponibles",
                    noFavoritesTitle: "Aucun auteur préféré",
                    noFavoritesMessage: "Touchez le cœur sur la page d’un auteur pour le retrouver ici.",
                    rowIdentifier: "author-row",
                    people: [],
                    order: .recent,
                    isLoading: false,
                    errorMessage: nil,
                    hasMore: false,
                    loadMoreFailed: false
                ) { _ in }
            } }
        case "wishlist-series-empty":
            inTab(.library) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    WishlistSeriesPage(series: []) { _ in }
                        .scrollAwayBar(String(localized: "Séries"), subtitle: String(localized: "Liste d'envies"))
                }
            } }
        case "friend-wishlist":
            // Pushed over the Amis tab, as the friend's "Liste d'envies" row opens it:
            // the showcase wishes, by kind of origin alone, as the server sends them.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    FriendWishlistScreen(
                        friendId: Self.camille.userId, friendName: Self.camille.displayName,
                        friendAvatar: Self.camille.avatar,
                        client: Self.friendWishesClient
                    )
                }
            } }
        case "friend-wish":
            // A cover of the friend's "Liste d'envies" opened: the book's page, to take it.
            inTab(.friends) { NavigationStack(path: .constant([0])) {
                Color.clear.navigationDestination(for: Int.self) { _ in
                    if let wish = Wish.previews.first {
                        FriendWishScreen(
                            wish: wish, friendId: Self.camille.userId, friendName: Self.camille.displayName,
                            friendAvatar: Self.camille.avatar
                        )
                            .closesAsPushed()
                    }
                }
            } }
        case "friends-one":
            // The Amis tab narrowed to Camille: the row of her page, then her rails.
            inTab(.friends) { NavigationStack {
                FriendsPage(
                    friends: Showcase.friendsWithAvatars, selected: Self.camille.userId,
                    shelf: Showcase.friendsShelf([Self.camille.userId]), soleFriend: Self.camille,
                    myShelf: nil, hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
                ) { _ in }
            } }
        case "friends-between":
            // The Amis tab narrowed to Camille between two books: her last
            // finished one in the reading hero's place.
            let hers = Showcase.friendsShelf([Self.camille.userId])
            let shelf = FriendsShelf(liked: hers.liked, finished: hers.finished, pile: hers.pile)
            inTab(.friends) { NavigationStack {
                FriendsPage(
                    friends: Showcase.friendsWithAvatars, selected: Self.camille.userId,
                    shelf: shelf, soleFriend: Self.camille,
                    myShelf: nil, hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
                ) { _ in }
            } }
        case "friends-empty":
            // The Amis tab narrowed to Hugo, who shares no book: the empty
            // state in place of his rows and rails.
            let friends = Showcase.friendsWithAvatars.map { friend in
                var friend = friend
                if friend.userId == "hugo" { friend.bookCount = 0 }
                return friend
            }
            inTab(.friends) { NavigationStack {
                FriendsPage(
                    friends: friends, selected: "hugo", shelf: FriendsShelf(),
                    soleFriend: friends.first { $0.userId == "hugo" },
                    myShelf: nil, hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
                ) { _ in }
            } }
        case "friends-many":
            // Fifteen friends, Chloé picked: two rows scrolled to her.
            inTab(.friends) { NavigationStack { ShowcaseFriends(count: 15, picked: "chloe") } }
        case "friends-five":
            // Five friends, every one shown: one row of large faces.
            inTab(.friends) { NavigationStack { ShowcaseFriends(count: 5, picked: nil) } }
        case "friends-nine":
            // Nine friends, Thomas picked: still one row, scrolled to him.
            inTab(.friends) { NavigationStack { ShowcaseFriends(count: 9, picked: "thomas") } }
        case "friends-ten":
            // Ten friends, every one shown: the first count on two rows.
            inTab(.friends) { NavigationStack { ShowcaseFriends(count: 10, picked: nil) } }
        case "statistics-first":
            inTab(.home) { NavigationStack {
                StatisticsPage(dashboard: .firstBook, years: []) { _ in }
            } }
        // The pile's two lists, opened from its rows.
        case "pile-books":
            inTab(.library) { NavigationStack { PileBooksScreen(view: ShelvesView(), client: .preview) } }
        case "pile-series":
            inTab(.library) { NavigationStack { PileSeriesScreen(client: .preview) } }
        case "pile":
            let pile = Showcase.pile(view: ShelvesView())
            inTab(.library) { NavigationStack {
                PilePage(
                    pile: pile,
                    upNext: Showcase.seriesPage(limit: 200, after: nil, mode: .all, state: nil)
                        .items.filter { !$0.isSetAside }.upNext,
                    genres: pile.genres, isLoading: false, errorMessage: nil
                ) { _ in }
                // The bar `PileScreen` draws.
                .scrollAwayBar(BookShelf.toRead.title)
            } }
        case "awaited-series", "awaited-recommended":
            // An edition awaited from a scan, with no copy on the shelf: the
            // saga's row still comes, from the saga the server names on it.
            // With who posted the screenshot, their picture beside their word.
            let isRecommended = name == "awaited-recommended"
            let edition = {
                var edition = Self.awaitedWithSaga
                guard isRecommended else { return edition }
                edition.recommendedBy = InfluencerPage.preview.handle
                edition.origin = .scan
                return edition
            }()
            let shown = Self.awaitedWithSagaShown
            let row = ReleaseSaga.row(Self.dungeonCrawlerCarlLacking, placing: shown)
            inTab(.library) { NavigationStack {
                AwaitedEditionPage(
                    edition: edition,
                    shown: shown,
                    store: edition.release.store,
                    isDescribing: false,
                    sagaVolumes: row.volumes,
                    sagaCurrentId: row.currentId,
                    recommenderPortrait: isRecommended ? InfluencerPage.preview.avatarURL : nil
                ) { _ in }
            } }
        case "awaited-recommendable", "awaited-recommended-words":
            // Connected on the preview client: « Conseillé par » in the menu,
            // its sheet, then the bubble; or the bubble already there.
            let edition = {
                var edition = AwaitedEdition.preview
                guard name == "awaited-recommended-words" else { return edition }
                let words = Showcase.local("Lis-le cet été, d'une traite.", "Read it this summer, in one go.")
                edition.recommendation = BookRecommendation(recommenderName: Showcase.local("Camille", "Chloe"), comment: words)
                edition.recommendedBy = edition.recommendation?.recommenderName
                return edition
            }()
            inTab(.library) { NavigationStack {
                AwaitedEditionScreen(edition: edition, client: .preview, coverClient: .preview, influencers: .preview)
            } }
        case "awaited-unsold", "awaited-on-sale", "awaited-preorder":
            // A recording awaited: out but not on Audible, sold there, or to
            // be ordered ahead.
            let edition = Self.awaitedRecording(
                daysAway: name == "awaited-preorder" ? 80 : -17, isSold: name != "awaited-unsold"
            )
            let shown: Book = {
                var shown = edition.cover
                shown.publisher = "Gallmeister"
                return shown
            }()
            inTab(.library) { NavigationStack {
                AwaitedEditionPage(
                    edition: edition, shown: shown, store: edition.release.store, isDescribing: false,
                    showsClose: false
                ) { _ in }
            } }
        case "author", "author-empty":
            inTab(.library) { NavigationStack {
                AuthorDetailPage(
                    name: "Robin Hobb", page: name == "author" ? .preview : nil,
                    isLoading: false, errorMessage: nil
                ) { _ in }
            } }
        case "influencer":
            // Connected on the preview client: the bar's heart and menu drawn.
            inTab(.library) { NavigationStack {
                InfluencerScreen(name: "@lecturesdelea", client: .preview)
            } }
        case "influencer-edit":
            InfluencerEditSheet(biography: InfluencerPage.preview.biography, accounts: InfluencerPage.preview.accounts) { _ in nil }
        case "influencer-pending":
            inTab(.library) { NavigationStack {
                InfluencerDetailPage(name: "@lecturesdelea", page: .previewUnknown, isLoading: false, errorMessage: nil) { _ in }
                    .generatingPill(true)
            } }
        case "influencers", "influencers-az", "influencers-loved", "influencers-loved-empty":
            let order: AuthorListOrder = switch name {
            case "influencers-az": .name
            case "influencers": .recent
            default: .loved
            }
            let accounts = FollowedInfluencer.previews(order: order)
            inTab(.library) { NavigationStack {
                InfluencerShelfPage(
                    influencers: name == "influencers-loved-empty" ? [] : order == .loved ? accounts.filter(\.favorite) : accounts,
                    order: order,
                    isLoading: false,
                    errorMessage: nil
                ) { _ in }
            } }
        case "narrator":
            inTab(.library) { NavigationStack {
                NarratorDetailPage(name: "Bernard Gabay", page: Self.narratorPage, isLoading: false, errorMessage: nil) { _ in }
            } }
        case "search", "search-empty", "search-results", "search-none":
            inTab(.home) {
                switch name {
                case "search-results": LibrarySearchPreview(query: "dungeon crawler card")
                case "search-none": LibrarySearchPreview(query: "dungeon", filter: SearchFilter(favorites: true))
                case "search-empty": LibrarySearchPreview(query: "")
                default:
                    LibrarySearchPreview(
                        query: "", recents: ["sanderson", "frieren"],
                        viewed: Array(SearchFixtures.library.prefix(8))
                    )
                }
            }
        case "suggestion":
            if let suggestion = Showcase.monthlyDiscoveries.suggestions.first {
                inTab(.home) { NavigationStack {
                    SuggestionPage(
                        suggestion: suggestion, shown: suggestion.cover, storeURL: suggestion.storeURL,
                        isDescribing: false,
                        choices: DiscoveryChoices(),
                        // A slow server: the choice is drawn before it answers.
                        onChoice: { _, _ in
                            try? await Task.sleep(for: .seconds(5))
                            return true
                        }
                    ) { _ in }
                } }
            }
        case "news-series-headline":
            inTab(.news) { NavigationStack {
                NewsPage(
                    agenda: Self.seriesHeadline, isLoading: false, errorMessage: nil,
                    onAction: { _ in }
                )
            } }
        case "news-full":
            inTab(.news) { NavigationStack {
                NewsPage(
                    agenda: Self.newsAgenda,
                    isLoading: false, errorMessage: nil, onAction: { _ in }
                )
            } }
        case "news-no-favorites":
            inTab(.news) { NavigationStack {
                NewsPage(
                    agenda: Self.newsAgendaWithoutFavorites,
                    missingFavorites: Showcase.missingFavorites,
                    hearted: Showcase.heartedFromCard,
                    isLoading: false, errorMessage: nil, onAction: { _ in }
                )
            } }
        case "goodreads-done":
            NavigationStack {
                GoodreadsDonePage(
                    outcome: .preview, preview: .preview, choices: choices, onShowLibrary: {}
                )
            }
        default:
            NavigationStack {
                GoodreadsSourcePage(summary: .preview, isLoading: false, onImport: {}, onHowTo: {})
            }
        }
    }
}
#endif

#if DEBUG
extension ShowcaseScreen {
    /// Dungeon Crawler Carl's sixth volume awaited as a recording from a scan,
    /// no copy on the shelf.
    static var awaitedWithSaga: AwaitedEdition {
        var edition = AwaitedEdition(
            id: "dcc-06-audio", format: .audiobook, state: .unannounced,
            title: Showcase.local("L'Œil de la Veuve du Chaos", "The Eye of the Bedlam Bride"),
            originalTitle: "The Eye of the Bedlam Bride", originalLanguage: .en,
            authors: ["Matt Dinniman"], date: nil, coverURL: Showcase.cover("dcc-06"), storeURL: nil,
            awaitedAt: .now, bookId: nil, ownerId: "me"
        )
        edition.release.series = SeriesMembership(
            id: "dungeon-crawler-carl--matt-dinniman--audio~fr", name: "Dungeon Crawler Carl",
            volume: 6, kind: .main
        )
        return edition
    }

    /// A recording awaited, so many days from its release.
    static func awaitedRecording(daysAway: Double, isSold: Bool) -> AwaitedEdition {
        AwaitedEdition(
            id: "awaited-recording", format: .audiobook, state: daysAway > 0 ? .announced : .available,
            title: Showcase.local("Dernier meurtre au bout du monde", "The Last Murder at the End of the World"),
            originalTitle: Showcase.local("Dernier meurtre au bout du monde", "The Last Murder at the End of the World"),
            originalLanguage: nil, authors: ["Stuart Turton"],
            date: Showcase.daysAgo(-daysAway).formatted(.iso8601.year().month().day()),
            coverURL: Showcase.cover("dernier-meurtre"),
            storeURL: isSold ? URL(string: "https://www.audible.fr") : nil,
            awaitedAt: Showcase.daysAgo(40), bookId: nil, ownerId: "me"
        )
    }

    /// The edition as its page draws it once described.
    static var awaitedWithSagaShown: Book {
        var shown = awaitedWithSaga.cover
        shown.synopsis = Showcase.local(
            "Septième étage du donjon : Carl et Princesse Beignet affrontent un immense jeu de chasse.",
            "The dungeon's next floor: Carl and Princess Donut face a vast hunting game."
        )
        return shown
    }

    /// The saga as its catalogue lists it, none of it held.
    static var dungeonCrawlerCarlLacking: [SeriesStripItem] {
        let titles = Showcase.local(
            ["Dungeon Crawler Carl", "Carl's Doomsday Scenario", "The Dungeon Anarchist's Cookbook",
             "The Gate of the Feral Gods", "The Butcher's Masquerade", "L'Œil de la Veuve du Chaos",
             "This Inevitable Ruin"],
            ["Dungeon Crawler Carl", "Carl's Doomsday Scenario", "The Dungeon Anarchist's Cookbook",
             "The Gate of the Feral Gods", "The Butcher's Masquerade", "The Eye of the Bedlam Bride",
             "This Inevitable Ruin"]
        )
        return titles.enumerated().map { index, title in
            let number = index + 1
            return .missing(
                key: "dcc-\(number)", number: number, title: title, forthcoming: number == 7,
                date: number == 7 ? "2026-12-11" : nil,
                coverURL: number <= 6 ? Showcase.cover(String(format: "dcc-%02d", number)) : nil
            )
        }
    }
}

/// The player of the showcase, answering its sleep timer and its play button
/// on its own, so its animations can be tried on a phone with no title
/// playing.
private struct ShowcasePlayer: View {
    /// Hypérion, the first of the Cantos the shelf listens to, on its audio
    /// cover; in English The Three-Body Problem, whose audio cover is modern
    /// where Hyperion's English one is not.
    @State private var item = PlayerPage.Item(
        title: Showcase.local("Hypérion", "The Three-Body Problem"),
        subtitle: Showcase.local("Les Cantos d'Hypérion · Tome 1", "Remembrance of Earth’s Past · Book 1"),
        coverURL: Showcase.cover(Showcase.local("hyperion-audio-01", "three-body-audio")),
        progress: .preview, isPlaying: true,
        isLoading: false, failure: nil, sleepMinutes: nil
    )
    private var isQueueOpen = false

    init(queue: [ListeningQueueEntry]? = nil) {
        if let queue {
            _item = State(initialValue: Self.opening.with(queue: queue))
            isQueueOpen = true
        }
    }

    private static let opening = PlayerPage.Item(
        title: Showcase.local("Hypérion", "The Three-Body Problem"),
        subtitle: Showcase.local("Les Cantos d'Hypérion · Tome 1", "Remembrance of Earth’s Past · Book 1"),
        coverURL: Showcase.cover(Showcase.local("hyperion-audio-01", "three-body-audio")),
        progress: .preview, isPlaying: true,
        isLoading: false, failure: nil, sleepMinutes: nil
    )

    var body: some View {
        PlayerPage(item: item, isQueueOpen: isQueueOpen) { action in
            perform(action)
        }
        .onShowcaseDemo("sleep") { step in perform(.sleep(minutes: Int(step.value ?? 15))) }
    }

    private func perform(_ action: PlayerAction) {
        switch action {
        case let .sleep(minutes):
            // Set, the timer starts the book, as the real player does.
            let isSet = item.sleepMinutes != minutes
            item = item.withSleep(isSet ? minutes : nil, left: TimeInterval(minutes * 60))
            if isSet { item.isPlaying = true }
        case .togglePlay:
            item = PlayerPage.Item(
                title: item.title, subtitle: item.subtitle, coverURL: item.coverURL,
                progress: item.progress, isPlaying: !item.isPlaying, isLoading: false,
                failure: nil, sleepMinutes: item.sleepMinutes, sleepEndsAt: item.sleepEndsAt
            )
        case let .reorder(entries):
            item.queue = entries
        default: break
        }
    }
}

/// The scan review as the showcase draws it: its row opens a volume's own
/// review, and an addition stays at work under its spinner.
@MainActor
enum ReviewShowcase {
    static let scanned: BookDraft = {
        var draft = BookDraft(
            title: "Le Nom du vent", authors: ["Patrick Rothfuss"], publisher: "Bragelonne",
            firstPublishedIn: 2007, synopsis: "Kvothe raconte sa propre légende.",
            genre: .fantasy, subgenres: ["Roman initiatique"], pageCount: 662,
            isbn13: "9782352943556",
            coverURL: Showcase.cover("nom-du-vent"),
            series: SeriesMembership(id: "kkc~fr", name: "Chronique du tueur de roi", volume: 1, kind: .main)
        )
        draft.language = .fr
        return draft
    }()

    /// A TikTok screenshot shared, after `-showcase-review shared`: who
    /// posted it is offered as the recommender, under the network's logo.
    static let shared: BookDraft = {
        var draft = scanned
        draft.recommendation = BookRecommendation(recommenderName: "@lecturesdelea")
        draft.recommendedOn = .tiktok
        return draft
    }()

    /// The second volume scanned, after `-showcase-review later`: the saga
    /// may then be awaited from it too.
    static let later: BookDraft = {
        var draft = scanned
        draft.title = "La Peur du sage"
        draft.isbn13 = nil
        draft.coverURL = Showcase.cover("peur-du-sage")
        draft.series = SeriesMembership(id: "kkc~fr", name: "Chronique du tueur de roi", volume: 2, kind: .main)
        return draft
    }()

    /// The reader's own copy, in the state asked for.
    static func copy(_ state: String?) -> Book? {
        guard let state, state.hasPrefix("held") else { return nil }
        var copy = Book(id: "kkc-1", title: "Le Nom du vent", authors: ["Patrick Rothfuss"], status: .read)
        copy.coverURL = Showcase.cover("nom-du-vent")
        copy.rating = 5
        copy.finishedAt = Calendar.current.date(from: DateComponents(year: 2026, month: 3, day: 14))
        switch state {
        case "held-edition": copy.isbn13 = scanned.isbn13
        case "held-kindle":
            copy.media = [.digital]
            copy.status = .toRead
            copy.addedAt = wish.wishedAt
        case "held-reading":
            copy.status = .reading
            copy.pageProgress = 46
        default: break
        }
        return copy
    }

    /// Its recording, wished for.
    static let wish = Wish(
        id: "kkc-1", title: "Le Nom du vent", authors: ["Patrick Rothfuss"], format: .audiobook, language: .fr,
        seriesName: "Chronique du tueur de roi", volume: 1, coverURL: Showcase.cover("nom-du-vent"), isbn13: nil,
        origin: .scan, originLabel: nil, friendId: nil,
        wishedAt: Calendar.current.date(from: DateComponents(year: 2026, month: 11, day: 12)) ?? .now
    )

    nonisolated static let volumes: [SeriesStripItem] = [
        .missing(key: "kkc-1", number: 1, title: "Le Nom du vent", forthcoming: false, coverURL: Showcase.cover("nom-du-vent")),
        .missing(
            key: "kkc-2", number: 2, title: "La Peur du sage", forthcoming: false,
            coverURL: Showcase.cover("peur-du-sage")
        ),
    ]

    static let client: ScanClient = {
        var client = ScanClient.preview
        client.sagaVolumes = { _, _ in volumes }
        client.awaitableFormats = { _, _ in [.audiobook] }
        client.holdings = { _, _, _ in
            await MainActor.run {
                let state = UserDefaults.standard.string(forKey: "showcase-review")
                return DraftHoldings(ownedCopy: copy(state), wanted: state == "wanted" || state == "held-wanted" ? [.wish(wish)] : [])
            }
        }
        client.add = { draft in await MainActor.run { draft.asReviewedBook } }
        client.wish = { _ in await MainActor.run { wish } }
        return client
    }()

    /// The second volume, described as the server would.
    static let discover: DiscoverClient = {
        var client = DiscoverClient.preview
        client.describe = { _ in
            var release = Release.preview
            release.title = "La Peur du sage"
            release.originalTitle = "The Wise Man's Fear"
            release.authors = ["Patrick Rothfuss"]
            release.synopsis = "Kvothe poursuit son récit : l'exil loin de l'Université, la cour du Maer et la quête des Chandrian."
            release.publisher = "Bragelonne"
            release.firstPublishedIn = 2011
            release.genre = .fantasy
            release.subgenres = ["Roman initiatique"]
            release.pageCount = nil
            release.coverURL = Showcase.cover("peur-du-sage")
            release.described = true
            return release
        }
        return client
    }()

    static func perform(_ action: ScanReviewAction, open: @escaping @MainActor (DiscoveryVolume) -> Void) async {
        switch action {
        case let .openLacking(volume): open(volume)
        case .save: try? await Task.sleep(for: .seconds(600))
        default: break
        }
    }
}
#endif

#if DEBUG
/// The Amis tab over the first friends of the showcase, whose avatars answer
/// a tap as the real tab does: one friend picked at a time, "Tous" again on
/// the same avatar.
private struct ShowcaseFriends: View {
    let count: Int
    @State var picked: String?

    var body: some View {
        let friends = Array(Showcase.manyFriends.prefix(count))
        FriendsPage(
            friends: friends, selected: picked,
            shelf: Showcase.friendsShelf(picked.map { [$0] } ?? ["lea", "hugo", "camille"]),
            soleFriend: friends.first { $0.userId == picked },
            myShelf: nil, hasNoFriend: false, isWaiting: false, loadFailed: nil, isInviting: false
        ) { action in
            if case .toggle(let id) = action { picked = picked == id ? nil : id }
        }
    }
}

/// The pushed page gets its tab and navigation insets after its initial
/// scroll anchor. Scroll again once both are known to see the last genres.
private struct ShowcaseGenreEnd: ViewModifier {
    @State private var position = ScrollPosition()

    func body(content: Content) -> some View {
        if ShowcaseDevice.anchor == "bottom" {
            content
                .scrollPosition($position)
                .onScrollGeometryChange(for: EdgeInsets.self) { $0.contentInsets } action: { _, insets in
                    if insets.top > 0, insets.bottom > 0 {
                        position.scrollTo(edge: .bottom)
                    }
                }
        } else {
            content
        }
    }
}

/// The wishlist's "Livres" with its pills live, so "Disponibles" and a genre
/// can be tried on the showcase's list.
private struct ShowcaseWishlistBooks: View {
    let wishlist: Wishlist
    @State var order: WishlistOrder = .added
    @State var availability: WishlistAvailability?
    @State private var genre: BookGenre?

    var body: some View {
        let shown = wishlist.narrowed(availability: availability)
        WishlistBooksPage(
            title: String(localized: "Livres"), months: shown.narrowed(format: nil, genre: genre).sections(by: order),
            genres: shown.genres, selectedGenre: genre, sources: wishlist.sources,
            orders: WishlistOrder.allCases, selectedOrder: order, availability: availability, offersAvailable: true,
            sharesGiftIdeas: wishlist.hasGiftIdeas
        ) { action in
            switch action {
            case let .selectOrder(picked): withAnimation(.smooth) { order = picked }
            case let .selectAvailability(picked): withAnimation(.smooth) { availability = picked }
            case let .selectGenre(picked): withAnimation(.smooth) { genre = picked }
            default: break
            }
        }
        .scrollAwayBar(String(localized: "Livres"), subtitle: String(localized: "Liste d'envies"))
    }
}
#endif

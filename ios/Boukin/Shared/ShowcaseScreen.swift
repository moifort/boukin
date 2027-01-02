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
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// The names this view draws; any other leaves the app on its tabs.
    static let names: Set<String> = Set([
        "goodreads", "goodreads-explain", "goodreads-reading", "goodreads-books", "goodreads-done",
        "goodreads-source", "subscription-trial", "subscription-lapsed", "premium", "libraries",
        "libraries-all", "goodreads-same-book", "goodreads-progress", "goodreads-not-goodreads",
        "goodreads-empty", "player-sleep", "player-queue", "settings", "preparation", "kindle", "audible",
        "kindle-library", "audible-library", "kindle-source", "audible-source", "review", "scan-no-result",
        "scan-no-result-link",
        "settings-blocked", "settings-not-asked", "notifications", "notifications-blocked",
        "notifications-not-asked", "settings-free", "settings-audible-only", "settings-exporting",
        "settings-export-failed", "settings-export-empty", "premium-spent", "premium-member",
        "premium-member-store", "demo-book", "demo-series", "demo-sync", "demo-sync-done", "demo-scan",
        "reading-progress-saving", "recommend-sheet", "recommend-sent", "awaited-recommendable",
        "awaited-recommended-words", "series", "shelf", "scan-review", "player", "books", "news-full",
        "news-no-favorites", "news-series-headline", "suggestion", "awaited-series", "awaited-recommended",
        "awaited-unsold", "awaited-on-sale", "awaited-preorder", "series-not-heard", "series-undated",
        "announced-volume-out", "announced-volume-out-audio", "announced-by-publisher",
        "announced-by-publisher-long", "announced-by-platform", "statistics", "friends-one",
        "friends-between", "friends-empty", "friends-many", "friends-five", "friends-nine", "friends-ten",
        "onboarding-audible", "onboarding-kindle", "onboarding-goodreads", "onboarding-audible-connected",
        "onboarding-audible-failed", "onboarding-amazon", "placeholder-covers", "shelf-checklist-hard",
    ]).union(ShowcaseTips.names)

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
                    if item == tab { content.modifier(TabPage(tab: item)) } else { Color.clear }
                }
            }
            Tab(
                TabSelection.scan.label, systemImage: TabSelection.scan.symbol,
                value: TabSelection.scan, role: TabSelection.scanRole
            ) {
                Color.clear
            }
            .hidden(TabSelection.addFloats(in: sizeClass))
        }
        .modifier(AddCorner { EmptyView() })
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
        // The save never answers: a key then « Enregistrer » shows the
        // working ring in the bar.
        case "reading-progress-saving":
            Color.clear.sheet(isPresented: .constant(true)) {
                ReadingProgressSheet(current: 214, pageCount: 662) { _, _ in
                    try? await Task.sleep(for: .seconds(3600))
                    return nil
                }
            }
        case "scan-no-result":
            ScanNoResultPage(onRetake: {}, onTypeTitle: {})
        case "scan-no-result-link":
            ScanNoResultPage.sharedLink(onChooseCapture: {}, onTypeTitle: {})
        case "placeholder-covers":
            ShowcasePlaceholderCovers()
        case "shelf-checklist-hard":
            NavigationStack {
                ShelfChecklistPage(
                    photo: ShelfImportFixtures.photo, books: ShowcasePlaceholderCovers.shelfBooks,
                    ticked: ShelfImportFixtures.ticked, sharesNothing: false, crop: ShelfImportFixtures.crop(of:)
                ) { _ in }
            }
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
        case "statistics":
            inTab(.home) { NavigationStack {
                StatisticsPage(dashboard: Showcase.dashboard, years: Showcase.readingYears) { _ in }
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
        case "suggestion":
            if let suggestion = Showcase.monthlyDiscoveries.suggestions.first {
                // Described, as the server answers it a moment after the page opened.
                let described = Showcase.release(of: .suggestion(id: suggestion.id, format: suggestion.format))
                inTab(.home) { NavigationStack {
                    SuggestionPage(
                        suggestion: suggestion,
                        shown: described?.book(id: "suggestion-\(suggestion.id)") ?? suggestion.cover,
                        storeURL: suggestion.storeURL,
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

#endif

import SwiftUI

/// The Home tab: a dashboard of reading statistics and the shelves worth a glance.
///
/// Reading progress is still not tracked — keeping it truthful would mean asking
/// the reader for a page number every evening. The page figures spread each
/// finished book over the days it was open instead.
struct HomeScreen: View {
    /// Opens the Series tab on one of its views: the sagas in progress from
    /// the progress card.
    let onShowSeries: (SeriesRequest) -> Void
    /// Opens the Library tab on one of its views: every card and tile of the
    /// dashboard leads to the list it counts — the books being read, the pile,
    /// the rated books, the favourites, the dropped ones, the whole shelf.
    let onShowLibrary: (LibraryRequest) -> Void
    /// Opens Découvrir, from « Prochaines sorties ».
    let onShowNews: () -> Void
    let onScan: () -> Void
    /// The empty library's shelf photo, which opens straight on the shelf scan.
    let onScanShelf: () -> Void
    /// A capture chosen from the hero, straight to the scan.
    let onScanCapture: (Data) -> Void
    /// Where the "Lisez avec vos amis" card's invitation comes from.
    private let friendsClient: FriendsClient
    /// The invitation the card asked for, sent through the share sheet the
    /// moment it comes back.
    @State private var invitation: FriendInvitation?

    @Binding private var widgetRoute: WidgetRoute?
    @State private var viewModel: HomeViewModel
    /// What the dashboard opened: pushed over it on a phone, beside it on an
    /// unfolded iPhone Duo, as Mail shows a message beside its inbox.
    @State private var detail: HomeDetail?
    /// Grows when a widget opens a page over one already open: the tab starts
    /// on a fresh stack, as the Library does.
    @State private var visit = 0
    /// Set by a release alert tapped: the hero turns to what it told.
    @State private var heroFocus: HeroFocus?
    /// Regular on the Duo's inner screen, where a detail opens beside the
    /// dashboard rather than over it.
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var showSettings = false
    /// The reader's captures, opened from the hero's page on what one brings.
    @State private var choosesCapture = false
    /// Audible or Kindle, connected from the empty shelf's start rows.
    @State private var openSource: ImportSource?
    /// The Goodreads import, opened from an empty library's hero.
    @State private var importingGoodreads = false
    /// The book read now, rated from its card on the page.
    @State private var ratedBook: Book?
    /// The book read now, whose page sheet its card opened.
    @State private var progressBook: Book?
    /// The book read now, marked read from its card: the sheet asks for its
    /// rating, and the book is finished once it closes, rated or not.
    @State private var finishedBook: Book?
    @State private var finishedRating: Double?
    /// The book the prompt was confirmed for, kept apart from the sheet's
    /// item, which is cleared before the sheet's dismissal runs. Nil when the
    /// prompt was cancelled or pulled down: nothing is finished then.
    @State private var pendingFinish: Book?
    /// The friends picked under the stars, who get the book once it is read.
    @State private var finishedRecommendTo: [String] = []
    /// The Audible player, in a build that carries it.
    @Environment(AudiblePlayer.self) private var player: AudiblePlayer?
    @Environment(\.playerPillPlacement) private var placement
    @Environment(\.accountAvatar) private var accountAvatar
    @Environment(\.accountFirstName) private var accountFirstName
    @Environment(\.discoveryTips) private var discoveryTips
    /// The Audible and Kindle passes started at onboarding, still bringing the
    /// library in.
    @State private var audibleSync = AudibleBackgroundSync.shared
    @State private var kindleSync = KindleBackgroundSync.shared
    /// The wait onboarding hands over to, which asks this tab for the dashboard.
    @State private var preparation = LibraryPreparation.shared
    /// Whether the bar shows its title and buttons over a page that opens on
    /// the carousel: empty as the page opens, scrolled by the bar's height,
    /// and while scrolling down; called back at the very top and by scrolling
    /// up below the hero.
    @State private var bar = ScrollBarState(isCalled: false)

    init(
        widgetRoute: Binding<WidgetRoute?> = .constant(nil),
        widgetOwner: String? = nil,
        onShowSeries: @escaping (SeriesRequest) -> Void,
        onShowLibrary: @escaping (LibraryRequest) -> Void,
        onShowNews: @escaping () -> Void = {},
        onScan: @escaping () -> Void,
        onScanShelf: @escaping () -> Void,
        onScanCapture: @escaping (Data) -> Void = { _ in },
        client: HomeClient = .live,
        friendsClient: FriendsClient = .live
    ) {
        _widgetRoute = widgetRoute
        self.onShowSeries = onShowSeries
        self.onShowLibrary = onShowLibrary
        self.onShowNews = onShowNews
        self.onScan = onScan
        self.onScanShelf = onScanShelf
        self.onScanCapture = onScanCapture
        self.friendsClient = friendsClient
        _viewModel = State(initialValue: HomeViewModel(client: client, widgetOwner: widgetOwner))
    }

    private func openWidget(_ request: WidgetRoute) {
        let wasOpen = detail != nil
        defer { if wasOpen, detail != nil { visit += 1 } }
        detail = nil
        let dashboard = viewModel.dashboard
        switch request.destination {
        case .statistics: detail = .statistics
        case .audio, .progress, .book:
            let books = (dashboard?.reading ?? []) + (dashboard?.toRead ?? [])
            guard let book = books.first(where: { $0.id == request.item }) else { return }
            if request.destination == .progress, book.tracksPages { progressBook = book }
            else { detail = .book(book) }
        case .release where request.item == nil:
            // A release alert tapped: the page back at its top, the hero on
            // the release it told.
            heroFocus = HeroFocus(alert: request.alert)
        case .release:
            guard let release = viewModel.releases.first(where: { $0.id == request.item }) else { return }
            switch release {
            case .volume(let volume): detail = .release(volume)
            case .awaited(let edition): detail = .awaited(edition)
            case .announced(let news): detail = .upcoming(news)
            }
        case .discovery:
            if let suggestion = viewModel.discoveries?.suggestions.first(where: { $0.id == request.item }) {
                detail = .discovery(suggestion)
            }
        case .home, .pile: break
        }
    }

    var body: some View {
        // What the dashboard opens sits beside it on an unfolded Duo, as Mail
        // sets a message beside its inbox, and is pushed over it on a phone.
        DetailSplit(item: $detail, onClose: afterClosing) {
            dashboard
                .pushesPlayerBook()
        } detail: { detail in
            detailContent(detail)
        }
        .id(visit)
        .task(id: widgetRoute) {
            guard let request = widgetRoute else { return }
            if viewModel.dashboard == nil {
                await viewModel.load()
            } else if request.destination == .release, request.item == nil {
                // What the alert told may have come out since the releases on
                // screen were read.
                await viewModel.reloadReleases()
            }
            guard !Task.isCancelled else { return }
            widgetRoute = nil
            openWidget(request)
        }
        // Refresh the figures after a write from any tab (deferred while off screen).
        .reloadsOnDataChange { await viewModel.load() }
        // One alert for both passes: two on one view would shadow each other.
        // Audible's is said first, Kindle's on the next appearance.
        .alert(
            audibleSync.errorMessage != nil ? "Import Audible interrompu" : "Import Kindle interrompu",
            isPresented: Binding(
                get: { audibleSync.errorMessage != nil || kindleSync.errorMessage != nil },
                set: { if !$0 { dismissSyncError() } }
            )
        ) {
            Button("OK", role: .cancel) { dismissSyncError() }
        } message: {
            Text("\(audibleSync.errorMessage ?? kindleSync.errorMessage ?? "") Vous pouvez relancer la synchronisation depuis les réglages.")
        }
        // A wish made or dropped from any tab comes into the rail, or leaves.
        .reloadsOnNotice(.boukinWishlistDidChange) { await viewModel.reloadWishes() }
        // A recording awaited or given up comes into the releases, or leaves.
        .reloadsOnNotice(.boukinAwaitedEditionsDidChange) { await viewModel.reloadReleases() }
        .sharesInvitation($invitation)
        .capturePicker(isPresented: $choosesCapture) { onScanCapture($0) }
        // Not on the unfolded screen, which draws no carousel.
        .onChange(of: !isSplit && viewModel.shownCaptureInvite != nil, initial: true) { _, isDrawn in
            if isDrawn { viewModel.countCaptureOpening() }
        }
        .sheet(isPresented: $showSettings) {
            SettingsHomeScreen()
        }
        // The import lands through the change notice, as every write does;
        // a connection alone does not, and takes its prompt off the hero.
        .sheet(item: $openSource, onDismiss: { Task { await viewModel.load() } }) { source in
            switch source {
            case .audible: AudibleImportScreen(onImported: { _ in openSource = nil })
            case .kindle: KindleImportScreen(onImported: { _ in openSource = nil })
            }
        }
        .fullScreenCover(isPresented: $importingGoodreads) {
            GoodreadsImportScreen(mode: .settings) { _ in
                importingGoodreads = false
                Task { await viewModel.load() }
            }
        }
        .sheet(item: $finishedBook, onDismiss: finishAfterPrompt) { book in
            FinishedBookSheet(book: book, loadFriends: { (try? await FriendsAPI.friends()) ?? [] }) { stars, friendIds in
                pendingFinish = book
                finishedRating = stars
                finishedRecommendTo = friendIds
                finishedBook = nil
            } onCancel: {
                finishedBook = nil
            }
        }
        .sheet(item: $progressBook) { book in
            ReadingProgressSheet(current: book.currentPage, pageCount: book.pageCount) { page, status in
                await viewModel.recordPage(book, page: page, then: status)
            }
        }
        .sheet(item: $ratedBook) { book in
            RatingPromptSheet(
                current: book.rating,
                onRemove: {
                    ratedBook = nil
                    Task { await viewModel.removeRating(book) }
                },
                onRate: { stars in
                    ratedBook = nil
                    Task { await viewModel.rate(book, stars: stars) }
                }
            )
        }
        .alert(
            "Action impossible",
            isPresented: Binding(get: { viewModel.actionError != nil }, set: { if !$0 { viewModel.actionError = nil } })
        ) {
            Button("OK", role: .cancel) { viewModel.actionError = nil }
        } message: {
            Text(viewModel.actionError ?? "")
        }
    }

    /// The dashboard, its toolbar and its first load: the root of the stack
    /// on a phone, the leading column beside a detail on an unfolded Duo.
    private var dashboard: some View {
        let opensOnHero = self.opensOnHero
        return content
            // The hero names the page, with the day: the bar keeps the title
            // for VoiceOver and the Back button, and draws none of its own.
            .navigationTitle("Accueil")
            .navigationBarTitleDisplayMode(.inline)
            .blankBarTitle()
            .toolbar {
                if opensOnHero {
                    // Over the hero the bar is empty; scrolling back up
                    // calls it, the page's name on the left and the avatar
                    // on the right.
                    ToolbarItem(placement: .topBarLeading) {
                        ScrollBarItem(bar: bar) {
                            Text("Accueil")
                                .font(.title2.weight(.bold))
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                    }
                    .sharedBackgroundVisibility(.hidden)
                    ToolbarItem(placement: .topBarTrailing) {
                        ScrollBarItem(bar: bar) {
                            avatarButton
                        }
                    }
                    .sharedBackgroundVisibility(.hidden)
                } else {
                    trailingButtons
                }
            }
            // The bar stays clear over the hero, as the TV app's does, the
            // buttons on their own glass. Called back over the rails, the page
            // blurs under it so its name sits on no rail's title.
            .scrollBarGround(
                bar,
                always: !opensOnHero,
                leavesWhole: opensOnHero,
                isEmpty: isTablet && placement?.isSidebarBeside == true
            )
            // Over the hero, the page opens with its figures tucked where its
            // empty bar stands.
            .discoveryTips([.statistics], clearBar: opensOnHero ? HomePage.openingOffset : 0)
            // The first time only: after that, writes made anywhere
            // arrive through the change notice below.
            .task {
                if preparation.isActive {
                    preparation.loadHome = {
                        await viewModel.load()
                        return viewModel.errorMessage == nil
                    }
                }
                await viewModel.loadOnAppear()
            }
            // Left for another tab or a page pushed over it: the discoveries
            // taken from the carousel leave the line while out of sight.
            .onDisappear { Task { await viewModel.releaseTaken() } }
    }

    @ToolbarContentBuilder
    private var trailingButtons: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) { avatarButton }
            .sharedBackgroundVisibility(.hidden)
    }

    /// The settings hold the account, the subscription and the connected
    /// sources: managing a linked Audible account is a setting, not an import,
    /// and lives there. The reader's avatar opens them, as the TV app's does:
    /// the account is what they are about.
    private var avatarButton: some View {
        AccountAvatarButton(avatar: accountAvatar, firstName: accountFirstName) {
            showSettings = true
        }
        .accessibilityIdentifier("home-settings")
    }

    /// Whether the page opens on a hero that runs up under the bar: on a
    /// phone or the folded Duo, the carousel once a release is due this week
    /// or the month's choice is ready, or the empty shelf's prompt before the
    /// first book.
    private var opensOnHero: Bool {
        guard !isSplit, !isTablet else { return false }
        return HomePage.opensOnHero(
            dashboard: viewModel.dashboard,
            recommendations: viewModel.recommendations,
            releases: viewModel.releases,
            seenReleases: viewModel.hiddenReleases,
            heroFocus: heroFocus,
            discoveries: viewModel.discoveries,
            popular: viewModel.popular,
            isSearchingDiscoveries: viewModel.isSearchingDiscoveries,
            isCompact: true,
            prompt: viewModel.shownPrompt,
            captureInvite: viewModel.shownCaptureInvite
        )
    }

    /// Whether a detail opens beside the dashboard: the Duo's inner screen.
    private var isSplit: Bool { sizeClass == .regular && !isTablet }

    /// An iPad, but for a window as narrow as a phone: the phone's page,
    /// larger, under a bar that holds the tabs and stays.
    private var isTablet: Bool { sizeClass == .regular && UIDevice.current.userInterfaceIdiom == .pad }

    /// The card's "Inviter": the link straight into the share sheet, as the
    /// Amis tab sends it.
    private func invite() async {
        do {
            invitation = try await friendsClient.invite()
        } catch {
            if !isCancellation(error) { _ = reportError(error) }
        }
    }

    @ViewBuilder
    private func detailContent(_ detail: HomeDetail) -> some View {
        switch detail {
        case let .book(book):
            // The book's own writes post the change notice this screen
            // reloads on: reloading here as well asked the server twice.
            BookScreen(card: book)
        case let .series(id, opening):
            SeriesScreen(seriesId: id, opening: opening)
        case let .release(volume):
            AnnouncedVolumeScreen(saga: volume.saga, volume: volume.volume)
        case let .awaited(edition):
            AwaitedEditionScreen(edition: edition) {
                Task { await viewModel.stopAwaiting(edition) }
            }
        case let .upcoming(release):
            UpcomingReleaseScreen(release: release)
        case let .wish(wish):
            WishScreen(wish: wish)
        case let .discovery(suggestion):
            SuggestionScreen(
                suggestion: suggestion,
                choices: viewModel.discoveryChoices,
                onChoice: viewModel.choose
            )
        case let .popular(book):
            AuthorWorkScreen(
                work: book.work, item: .acclaimedBook(key: book.key, format: book.format),
                author: book.authors.first ?? "", origin: .discover, wishOrigin: .discovery
            )
        case let .recommendation(recommendation):
            // Adding the book posts `.boukinDataDidChange`, which already
            // reloads this screen (and closing reloads again), so `onAdded`
            // does not need to trigger a duplicate full refresh.
            FriendBookScreen(
                friendId: recommendation.friendId,
                bookId: recommendation.bookId,
                friendName: recommendation.friendName,
                isRecommended: true
            )
        case let .author(author):
            // The author of an edition awaited, or of a recording a narrator
            // read, may have no book in the library.
            AuthorScreen(key: author.key, name: author.name, isOffered: true)
        case let .narrator(narrator):
            NarratorScreen(key: narrator.key, name: narrator.name)
        case .genres:
            GenreInsightsScreen(model: viewModel.statistics)
        case .statistics:
            HomeStatisticsScreen(
                dashboard: viewModel.dashboard,
                onShowLibrary: onShowLibrary,
                model: viewModel.statistics
            )
        }
    }

    /// What a closed detail leaves to refresh. A saga's first opening may have
    /// built the catalogue its bar is measured on, and reading a catalogue is
    /// no write, so no notice says so. A discovery closed is asked again: what
    /// its page decided takes the book off, and the next one comes in.
    private func afterClosing(_ detail: HomeDetail) {
        switch detail {
        case .series: Task { await viewModel.load() }
        case let .discovery(suggestion):
            // Turned down or taken on its page: gone from the hero before it shows.
            let choices = viewModel.discoveryChoices
            if choices.isTurnedDown(suggestion) || choices.isTakenHere(suggestion) { viewModel.hideFromHero(.discovery(suggestion)) }
            Task { await viewModel.loadDiscoveries() }
        // Added from its page: the hero lets it go.
        case .popular: Task { await viewModel.loadPopular() }
        // Added or wished from the friend's page: the hero lets it go.
        case .recommendation: Task { await viewModel.load() }
        case .book, .release, .awaited, .upcoming, .wish, .author, .narrator, .genres, .statistics: break
        }
    }

    @ViewBuilder
    private var content: some View {
        if let dashboard = viewModel.dashboard {
            // Drawn even for an empty library: every card sketches what it will
            // hold, and the scan prompt leads the page until the first book.
            HomePage(
                    dashboard: dashboard,
                    recommendations: viewModel.recommendations,
                    releases: viewModel.releases,
                    wishlist: Wishlist(wishes: viewModel.wishes.wishes, awaited: viewModel.awaited),
                    seenReleases: viewModel.hiddenReleases,
                    heroFocus: heroFocus,
                    prompt: viewModel.shownPrompt,
                    captureInvite: viewModel.shownCaptureInvite,
                    discoveries: viewModel.discoveries,
                    popular: viewModel.popular,
                    isSearchingDiscoveries: viewModel.isSearchingDiscoveries,
                    isSideBySide: isSplit && detail == nil,
                    isCompact: !isSplit,
                    isTablet: isTablet,
                    onBarCalled: { bar.call($0) },
                    onLeftTop: { bar.leaveTop($0) },
                    onDiscoveryChoice: viewModel.choose,
                    discoveryChoices: viewModel.discoveryChoices,
                    onPopularChoice: viewModel.choose,
                    onTakeRecommendation: viewModel.take,
                    onDismissRecommendation: viewModel.dismiss,
                    onDismissPrompt: viewModel.dismiss,
                    onTakeRelease: viewModel.take,
                    listeningState: { ListeningButtonState.of($0, player: player) },
                    isDownloaded: { book in
                        ListeningTitle(book: book).map { player?.downloads.isDownloaded($0.asin) == true } ?? false
                    }
                ) { action in
                    switch action {
                    case let .showLibrary(request): onShowLibrary(request)
                    case let .showSeries(request): onShowSeries(request)
                    case .showNews: onShowNews()
                    case let .openSeries(id, opening): detail = .series(id, opening)
                    case let .openBook(book): detail = .book(book)
                    case let .openWish(wish): detail = .wish(wish)
                    case .openGenres: detail = .genres
                    case .showStatistics:
                        // Found: its bubble has nothing left to show.
                        (discoveryTips ?? .shared).understand(.statistics)
                        detail = .statistics
                    case let .finishBook(book):
                        finishedRating = nil
                        pendingFinish = nil
                        finishedBook = book
                    case let .rateBook(book): ratedBook = book
                    case let .rateLastFinished(book, stars): Task { await viewModel.rate(book, stars: stars) }
                    case let .listen(book, state): player?.press(state, on: book)
                    case let .recordProgress(book): progressBook = book
                    case .scan: onScan()
                    case .scanShelf: onScanShelf()
                    case let .connectSource(source): openSource = source
                    case .importGoodreads: importingGoodreads = true
                    case let .openRelease(.volume(volume)): detail = .release(volume)
                    case let .openRelease(.awaited(edition)): detail = .awaited(edition)
                    case let .openRelease(.announced(release)): detail = .upcoming(release)
                    case let .openAuthor(author): detail = .author(author)
                    case let .openNarrator(narrator): detail = .narrator(narrator)
                    case let .openDiscovery(suggestion): detail = .discovery(suggestion)
                    case let .openPopular(book): detail = .popular(book)
                    case let .seeRelease(release): viewModel.see(release)
                    case let .unseeRelease(release): viewModel.unsee(release)
                    case .openPrompt(.audible): openSource = .audible
                    case .openPrompt(.kindle): openSource = .kindle
                    case .openPrompt(.friends): Task { await invite() }
                    case .openPrompt(.screenshot): choosesCapture = true
                    case let .openRecommendation(recommendation): detail = .recommendation(recommendation)
                    case let .hideFromHero(item): viewModel.hideFromHero(item)
                    }
                }
                .refreshable { await viewModel.load() }
        } else if let errorMessage = viewModel.errorMessage {
            EmptyState.failure("Accueil indisponible", message: errorMessage) {
                await viewModel.load()
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    /// Finishes the book the prompt was confirmed for, then rates it when the
    /// reader gave stars. A prompt cancelled or pulled down finishes nothing.
    private func finishAfterPrompt() {
        guard let book = pendingFinish else { return }
        let stars = finishedRating
        let friendIds = finishedRecommendTo
        pendingFinish = nil
        finishedRating = nil
        finishedRecommendTo = []
        Task {
            await viewModel.finish(book)
            if let stars { await viewModel.rate(book, stars: stars) }
            if !friendIds.isEmpty { await viewModel.recommend(book, to: friendIds) }
        }
    }

    /// Clears the pass whose failure was just said: Audible's first, as the
    /// alert shows it first.
    private func dismissSyncError() {
        if audibleSync.errorMessage != nil {
            audibleSync.errorMessage = nil
        } else {
            kindleSync.errorMessage = nil
        }
    }
}

/// What the dashboard opens, pushed over it or beside it.
private enum HomeDetail: Identifiable {
    case book(Book)
    case series(String, SeriesOpening?)
    case release(DiscoveryVolume)
    case awaited(AwaitedEdition)
    /// A favourite author's news, opened as Actualités opens it.
    case upcoming(UpcomingRelease)
    /// A book of "Liste d'envies".
    case wish(Wish)
    case discovery(Suggestion)
    case popular(AcclaimedBook)
    /// A friend's recommendation: their copy's page.
    case recommendation(ReceivedRecommendation)
    case author(AuthorDestination)
    case narrator(NarratorDestination)
    case genres
    case statistics

    var id: String {
        switch self {
        case let .book(book): "book-\(book.id)"
        case let .series(id, _): "series-\(id)"
        case let .release(volume): "release-\(volume.id)"
        case let .awaited(edition): "awaited-\(edition.id)"
        case let .upcoming(release): "upcoming-\(release.id)"
        case let .wish(wish): "wish-\(wish.id)"
        case let .discovery(suggestion): "discovery-\(suggestion.id)"
        case let .popular(book): "popular-\(book.id)"
        case let .recommendation(recommendation): "recommendation-\(recommendation.id)"
        case let .author(author): "author-\(author.key)"
        case let .narrator(narrator): "narrator-\(narrator.key)"
        case .genres: "genres"
        case .statistics: "statistics"
        }
    }
}

/// The statistics, from the line of figures under the home screen's hero: the
/// dashboard's figures in full, and the years read, a cover per book, drawn
/// from their snapshot and refreshed when the page opens. The genres open the
/// genres read, a cover its book, both pushed on the statistics' stack.
private struct HomeStatisticsScreen: View {
    let dashboard: Dashboard?
    let onShowLibrary: (LibraryRequest) -> Void
    let model: StatisticsViewModel

    @State private var genres: GenresDestination?
    @State private var openedBook: Book?
    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    var body: some View {
        Group {
            if let dashboard {
                StatisticsPage(dashboard: dashboard, years: model.years) { action in
                    switch action {
                    case let .showLibrary(request): onShowLibrary(request)
                    case .openGenres: genres = GenresDestination()
                    case let .openBook(book): openedBook = book
                    default: break
                    }
                }
            } else {
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .toolbar {
            if closing.showsCloseButton {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) {
                        closing.close(dismissPresentation)
                    }
                }
            }
        }
        .pushesDetail(item: $genres) { _ in
            GenreInsightsScreen(model: model)
        }
        .pushesDetail(item: $openedBook) { book in
            BookScreen(card: book)
        }
        .refreshable { await model.loadYears() }
        .task { await model.loadYears() }
        .reloadsOnDataChange { await model.loadYears() }
    }

    private struct GenresDestination: Identifiable {
        var id: String { "genres" }
    }
}

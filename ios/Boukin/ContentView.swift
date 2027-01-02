import Combine
import PhotosUI
import SwiftUI

enum TabSelection: Int, CaseIterable, Identifiable {
    case home, library, news, friends, scan
    var id: Int { rawValue }

    var label: String {
        switch self {
        case .home: String(localized: "Accueil")
        case .library: String(localized: "Bibliothèque")
        case .news: String(localized: "Découvrir")
        case .friends: String(localized: "Amis")
        case .scan: String(localized: "Scanner")
        }
    }

    var symbol: String {
        switch self {
        case .home: "house"
        // An open book, as the Books app wears on its icon.
        case .library: "book"
        // What the app finds for the reader, as its AI features wear it.
        case .news: "sparkles"
        case .friends: "person.2"
        // A plain plus: the sheet it opens adds a book many ways, not only
        // by photo, so a camera would promise too little.
        case .scan: "plus"
        }
    }

    /// The tab as the bar and the sidebar name it. `isWhite`, in an iPad's dark
    /// sidebar: the system draws a symbol in the tint, which there is the grey
    /// of the selected row's plate.
    func title(isWhite: Bool) -> some View {
        Label {
            Text(verbatim: label)
        } icon: {
            if isWhite, let white = UIImage(systemName: symbol)?.withTintColor(.white, renderingMode: .alwaysOriginal) {
                Image(uiImage: white)
            } else {
                Image(systemName: symbol)
            }
        }
    }

    /// The role that sets the "Scanner" entry apart from the content tabs. On a
    /// phone, iOS 26 detaches the `.search` role; iOS 27 folded it back into the
    /// row and introduced `.prominent` for a tab standing on its own. An iPad
    /// shows the entry only in a narrow window, as a symbol: on its whole
    /// screen `FloatingAddButton` takes its place. `.prominent` sits behind the
    /// SDK that defines it, so the app still builds with Xcode 26.
    @MainActor static var scanRole: TabRole {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *), UIDevice.current.userInterfaceIdiom != .pad {
            return .prominent
        }
        #endif
        return .search
    }

    /// Whether the tabs stand in the bar at the top: on an iPad's whole screen,
    /// never in a narrow window nor on the unfolded Duo, which keep them at the
    /// foot.
    @MainActor static func standAtTop(in sizeClass: UserInterfaceSizeClass?) -> Bool {
        sizeClass == .regular && UIDevice.current.userInterfaceIdiom == .pad
    }

    /// Whether the tabs take the middle of the bar at the top: not while an
    /// iPad's sidebar stands beside the page and holds them.
    @MainActor static func fillBar(in sizeClass: UserInterfaceSizeClass?, _ placement: PlayerPillPlacement?) -> Bool {
        standAtTop(in: sizeClass) && placement?.isSidebarBeside != true
    }

    /// Whether adding a book is the large plus in the corner rather than an
    /// entry of the bar: wherever the bar stands at the top.
    @MainActor static func addFloats(in sizeClass: UserInterfaceSizeClass?) -> Bool {
        standAtTop(in: sizeClass)
    }
}

struct ContentView: View {
    /// An invitation the reader arrived on by tapping a link, owned by
    /// `AuthRoot` so that it survives signing in, and cleared once taken up.
    @Binding var invitation: InvitationRequest?
    @Binding var widgetRoute: WidgetRoute?
    let widgetOwner: String?
    @State private var homeRoute: WidgetRoute?
    /// The friend an invitation just joined, celebrated on the Amis tab.
    @State private var welcomedFriend: String?
    /// The invitations waiting for the reader's answer, counted on the Amis tab.
    @State private var received = ReceivedInvitationsViewModel(client: .live)
    /// Grows when an invitation's alert was tapped: the Amis tab goes to its top.
    @State private var invitationsAsked = 0
    /// Whether the showcase played its welcome already.
    @State private var showcaseWelcomed = false
    /// Why the invitation could not be taken up: expired, spent, the reader's own.
    @State private var invitationError: String?
    /// Set as onboarding ends: the first opening asks once for a pasted link.
    @AppStorage(PastedInvitation.pendingKey) private var pastedInvitationPending = false
    @State private var offersPastedInvitation = false

    @State private var selectedTab: TabSelection = Self.openingTab
    /// The last real content tab, restored when the scan cover is dismissed.
    @State private var lastContentTab: TabSelection = Self.openingTab
    /// The Library view the dashboard asked for, handed to the Library tab.
    @State private var libraryMode: LibraryRequest?
    /// What an iPad's sidebar offers under the tabs, as the library says it.
    @State private var libraryLists = LibraryShelves().lists
    /// The list the library stands on: its row is the sidebar's selected one.
    @State private var libraryStandsOn: LibraryList?
    /// Grows when the library is asked to leave that list for its own page.
    @State private var libraryLeavesList = 0
    /// The same for the Library tab's series shelf.
    @State private var seriesMode: SeriesRequest?
    /// The friend a Découvrir pill asked for, handed to the Amis tab.
    @State private var friendRequest: String?
    /// The add sheet, behind the tab bar's scan button: the camera, the last
    /// photos and a title for the AI to look up, from every tab.
    @State private var showAddSheet = false
    /// The add sheet opens on its title field: a scan that recognized nothing
    /// hands the reader to the typed title.
    @State private var addSheetTypesTitle = false
    /// What a scan was closed for, carried out once its cover has gone.
    @State private var afterScan: AfterScan?
    /// The scan asked for over a book page, begun once that page has gone.
    @State private var afterPage: ScanScreen.Start?
    /// What the add sheet chose, acted on once it has closed: the scanner and
    /// the picker are presentations of their own and would fight the sheet on
    /// its way out.
    @State private var pendingSource: AddBookSource?
    @State private var shelfStart: ShelfStart?
    /// The offer, for a free reader who chose the shelf import.
    @State private var shelfPaywall = false
    @Environment(SubscriptionStore.self) private var subscriptions
    @State private var showPhotoPicker = false
    @State private var pickedPhoto: PhotosPickerItem?
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.colorScheme) private var colorScheme
    /// When the app last left the screen, so that a return after a while asks
    /// every list again. Nil while the app is in front.
    @State private var backgroundedAt: Date?
    /// The Audible player: one for the whole app, so the title plays on
    /// whatever tab is open.
    @State private var player = Self.isShowcase ? Self.showcasePlayer : WidgetPlayback.player()
    /// The book the player's three dots asked for, pushed on the tab in front
    /// once the player has closed.
    @State private var pendingPlayerBook: String?
    @State private var playerBookRoute = PlayerBookRoute()
    /// The books a scan is adding to the wishlist, floating over every tab.
    @State private var arrivals = Self.openingArrivals
    /// The scan open, the reviews put away and the books just added.
    @State private var desk = Self.openingDesk
    /// The book pages put away, and the one taken up again.
    @State private var pages = Self.openingPages
    /// A scan or a book page shrinks into its floating cover, and grows out of it.
    @Namespace private var floatZoom
    /// Where the player's pill sits, and whether the player is open over it.
    @State private var pillPlacement = PlayerPillPlacement()

    /// The shelf import's opening step, boxed so a cover can be keyed on it.
    private struct ShelfStart: Identifiable {
        let id = UUID()
        let start: ShelfImportScreen.Start
    }

    var body: some View {
        root
            .environment(pages)
            .environment(\.coverWash, TabSelection.standAtTop(in: sizeClass) ? .vividCoverWash : .paleCoverWash)
            .modifier(LightBarEdge(placement: pillPlacement))
            .sheet(isPresented: addSheetPresented, onDismiss: actOnPendingSource) {
                addSheet(onClosePanel: nil)
            }
            .fullScreenCover(item: openScan, onDismiss: finishScan) { scan in
                ScanScreen(session: scan) { leave(scan, by: $0) }
                    .id(scan.id)
                    .interactiveDismissDisabled(!scan.isReviewing)
                    .navigationTransition(.zoom(sourceID: scan.id.uuidString, in: floatZoom))
            }
            .fullScreenCover(item: $shelfStart, onDismiss: finishScan) { boxed in
                ShelfImportScreen(
                    start: boxed.start,
                    onDismiss: { close($shelfStart, opened: boxed) },
                    onTypeTitle: { close($shelfStart, opened: boxed, then: .typeTitle) }
                )
            }
            .sheet(isPresented: $shelfPaywall) {
                PremiumSheet(trigger: .shelfImport)
            }
            .photosPicker(isPresented: $showPhotoPicker, selection: $pickedPhoto, matching: .images)
            .onChange(of: pickedPhoto) { _, item in
                guard let item else { return }
                pickedPhoto = nil
                Task {
                    guard let data = try? await item.loadTransferable(type: Data.self) else { return }
                    begin(.photo(data))
                }
            }
            // The link does everything: tapped, it is taken up at once, and
            // the Amis tab opens on the friend arriving among the others.
            // Once signed in and past onboarding — `AuthRoot` holds it until
            // this view exists.
            .onChange(of: widgetRoute, initial: true) { _, route in
                guard let route else { return }
                widgetRoute = nil
                pendingPlayerBook = nil
                pillPlacement.isPlayerOpen = false
                pages.putAwayOpen()
                switch route.destination {
                case .pile:
                    libraryMode = LibraryRequest(filter: .status(.toRead))
                    selectedTab = .library
                case .audio where player.title != nil:
                    pillPlacement.isPlayerOpen = true
                default:
                    selectedTab = .home
                    homeRoute = route
                }
            }
            .task(id: invitation) {
                guard let request = invitation else { return }
                invitation = nil
                // Apart from this task: clearing `invitation` changes its id, and SwiftUI
                // cancels it, with the acceptance it was awaiting (the same mistake broke
                // Android's, found by the E2E run on 2026-11-30).
                Task { await accept(request) }
            }
            .task(id: pastedInvitationPending) { await offerPastedInvitation() }
            .sheet(isPresented: $offersPastedInvitation) {
                PastedInvitationSheet { action in
                    offersPastedInvitation = false
                    if case let .paste(text) = action { takeUp(pasted: text) }
                }
            }
            .alert(
                "Invitation refusée",
                isPresented: .init(
                    get: { invitationError != nil },
                    set: { if !$0 { invitationError = nil } }
                )
            ) {
                Button("OK", role: .cancel) { invitationError = nil }
            } message: {
                Text(invitationError ?? "")
            }
            // A page shared from Safari or a bookshop app: the extension left it
            // in the container both halves see, and this is where it is picked
            // up. On every return to the front, because the extension cannot
            // bring the app forward itself — the reader shares, then opens
            // Boukin, and the book is waiting for them.
            .task { takeSharedIntake() }
            #if DEBUG
            // The App Store preview's scene plays itself (`-showcase-demo`).
            .showcaseDemoStage()
            // The App Store panels draw their own 9:41 over a capture without one.
            .statusBarHidden(ProcessInfo.processInfo.arguments.contains("-showcase-no-status-bar"))
            .onShowcaseDemo("welcome") { step in welcomedFriend = step.target }
            .onChange(of: ShowcaseDemo.shared.index, initial: true) { _, _ in
                switch ShowcaseDemo.shared.scene?.tab {
                case "home": selectedTab = .home
                case "library": selectedTab = .library
                case "news": selectedTab = .news
                case "friends": selectedTab = .friends
                default: break
                }
            }
            #endif
            // A token APNs rotated reaches the server on the next launch.
            .task { await PushRegistrar.shared.refreshRegistration() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .background, backgroundedAt == nil { backgroundedAt = .now }
                if phase == .active {
                    takeSharedIntake()
                    refreshAfterAbsence()
                }
            }
            // An announcement tapped: it is in Découvrir. Taken on appearing
            // too, for the alert that launched the app.
            .onReceive(NotificationCenter.default.publisher(for: .boukinOpenNews)) { _ in
                openNewsFromAlert()
            }
            .onAppear(perform: openNewsFromAlert)
            // A release out tapped: the home's hero turns to it, on appearing too.
            .onReceive(NotificationCenter.default.publisher(for: .boukinOpenHome)) { _ in
                openHomeFromAlert()
            }
            .onAppear(perform: openHomeFromAlert)
            // An invitation tapped: its card waits in the Amis tab. On appearing too.
            .onReceive(NotificationCenter.default.publisher(for: .boukinOpenInvitations)) { _ in
                openInvitationsFromAlert()
            }
            .onAppear(perform: openInvitationsFromAlert)
            .onReceive(NotificationCenter.default.publisher(for: .boukinInvitationReceived)) { _ in
                Task { await received.load() }
            }
            .task { await received.load() }
            .onReceive(NotificationCenter.default.publisher(for: .boukinOpenLibrary)) { _ in
                pages.putAwayOpen()
                selectedTab = .library
            }
            .onChange(of: selectedTab) { _, tab in
                // The scan tab is a button, not a destination: it opens the add
                // sheet — the camera, and the photos the camera alone would not
                // reach — and hands the selection straight back, so the tab bar
                // never shows a selected "Scanner" with nothing behind it.
                if tab == .scan {
                    showAddSheet = true
                    selectedTab = lastContentTab
                } else {
                    lastContentTab = tab
                }
                if tab == .friends { Task { await received.load() } }
                #if DEBUG
                welcomeInShowcase(on: tab)
                #endif
            }
    }

    private func openNewsFromAlert() {
        guard PushRegistrar.shared.takePendingNews() else { return }
        pages.putAwayOpen()
        selectedTab = .news
    }

    private func openHomeFromAlert() {
        guard let route = PushRegistrar.shared.takePendingHomeRoute() else { return }
        pendingPlayerBook = nil
        pillPlacement.isPlayerOpen = false
        pages.putAwayOpen()
        selectedTab = .home
        homeRoute = route
    }

    private func openInvitationsFromAlert() {
        guard PushRegistrar.shared.takePendingInvitations() else { return }
        pendingPlayerBook = nil
        pillPlacement.isPlayerOpen = false
        pages.putAwayOpen()
        // Already in front, the tab does not change, and asks nothing by itself.
        if selectedTab == .friends { Task { await received.load() } }
        selectedTab = .friends
        invitationsAsked += 1
    }

    #if DEBUG
    /// `-showcase-welcome <friend>`: the first visit to Amis welcomes that
    /// friend as an accepted invitation does, confetti and all, for the App
    /// Store preview.
    private func welcomeInShowcase(on tab: TabSelection) {
        let arguments = ProcessInfo.processInfo.arguments
        guard Showcase.isOn, tab == .friends, !showcaseWelcomed,
              let flag = arguments.firstIndex(of: "-showcase-welcome"), arguments.indices.contains(flag + 1)
        else { return }
        showcaseWelcomed = true
        let friend = arguments[flag + 1]
        Task {
            try? await Task.sleep(for: .seconds(0.8))
            welcomedFriend = friend
        }
    }
    #endif

    /// The first opening after onboarding: a link waiting on the pasteboard
    /// is most likely the invitation the web page copied before the install.
    private func offerPastedInvitation() async {
        #if DEBUG
        if Showcase.isOn, ProcessInfo.processInfo.arguments.contains("-showcase-paste-invitation") {
            offersPastedInvitation = true
            return
        }
        #endif
        guard pastedInvitationPending else { return }
        pastedInvitationPending = false
        guard invitation == nil, await PastedInvitation.pasteboardHoldsALink() else { return }
        offersPastedInvitation = true
    }

    /// What the Paste button handed over, taken up as a tapped link would be.
    private func takeUp(pasted text: String) {
        guard let code = InvitationLink.code(fromPasted: text) else {
            invitationError = String(localized: "Ce lien n'est pas une invitation Boukin.")
            return
        }
        invitation = InvitationRequest(code: code)
    }

    /// Takes an invitation up and shows the friend it joined. Accepting
    /// changes no library, so the Amis tab is told here to ask again.
    private func accept(_ request: InvitationRequest, client: FriendsClient = .live) async {
        do {
            let friend = try await client.accept(request.code)
            NotificationCenter.default.post(name: .boukinDataDidChange, object: nil)
            pages.putAwayOpen()
            // The card of an invitation sent as well as shared goes with it.
            if selectedTab == .friends { Task { await received.load() } }
            selectedTab = .friends
            welcomedFriend = friend.userId
        } catch {
            guard !isCancellation(error) else { return }
            invitationError = reportError(error)
        }
    }

    /// How long the app must stay in the background before returning to the
    /// front triggers a full reload: brief app switches (messages, lock/unlock)
    /// do not wake the network.
    static let absenceRefreshDelay: TimeInterval = 60

    /// A return to the front: iOS kept the app alive, so no screen loads
    /// again by itself, yet the release watch, a Kindle or Audible sync or a
    /// friend may have written in the meantime — a few minutes reading on the
    /// Kindle are enough to move a progress. The change notice with no object
    /// says anything may have moved, and the visible screen reloads where the
    /// reader left it while hidden tabs wait until selected. A glance at the
    /// notification centre or a brief app switch does not count.
    private func refreshAfterAbsence() {
        defer { backgroundedAt = nil }
        guard let left = backgroundedAt,
              Date.now.timeIntervalSince(left) >= Self.absenceRefreshDelay
        else { return }
        NotificationCenter.default.post(name: .boukinDataDidChange, object: nil)
        Task { await received.load() }
    }

    /// Whatever the share extension left, turned into the flow that suits it: a
    /// shared image goes through the scan, a page through its link, a selection
    /// through the title lookup. Nothing to take is the ordinary case.
    private func takeSharedIntake() {
        #if DEBUG
        // What the share extension left belongs to the reader's real app.
        if Showcase.isOn { return }
        #endif
        guard desk.open == nil, pages.open == nil, shelfStart == nil,
            let taken = SharedIntake.take(),
            let start = taken.intake.start(image: taken.image)
        else { return }
        desk.begin(start, origin: .share)
    }

    /// The showcase leaves the reader's own listening alone: no pill of the
    /// title they last played over its captures, no licence asked for it.
    private static var isShowcase: Bool {
        #if DEBUG
        Showcase.isOn
        #else
        false
        #endif
    }

    /// `-showcase-playing`: a title paused in its pill, over the tabs.
    private static var showcasePlayer: AudiblePlayer {
        let player = AudiblePlayer()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-showcase-playing") {
            var title = ListeningTitle.preview
            title.bookID = Showcase.books.first { $0.title == title.title && $0.format == .audiobook }?.id
            player.showcase(title)
        }
        #endif
        return player
    }

    /// The tabs, or the one page a showcase capture names (`-showcase-screen`).
    @ViewBuilder private var root: some View {
        #if DEBUG
        if Showcase.isOn, ShowcaseDemo.shared.isOn {
            // The preview's reel: each scene on its own page, drawn afresh.
            if let screen = ShowcaseDemo.shared.scene?.screen {
                ShowcaseScreen(name: screen).id(ShowcaseDemo.shared.index)
            } else {
                tabs
            }
        } else if Showcase.isOn, let screen = ShowcaseDevice.screen {
            ShowcaseScreen(name: screen)
        } else {
            tabs
        }
        #else
        tabs
        #endif
    }

    /// The tab the app opens on: Accueil, or the one a showcase capture names.
    private static var openingTab: TabSelection {
        #if DEBUG
        if Showcase.isOn, let tab = ShowcaseDevice.tab { return tab }
        #endif
        return .home
    }

    private static var openingArrivals: WishlistArrivals {
        #if DEBUG
        if Showcase.isOn { return .showcase }
        #endif
        return WishlistArrivals()
    }

    private static var openingDesk: ScanDesk {
        #if DEBUG
        if Showcase.isOn { return .showcase }
        #endif
        return ScanDesk()
    }

    private static var openingPages: BookPageDesk {
        #if DEBUG
        if Showcase.isOn { return .showcase }
        #endif
        return BookPageDesk()
    }

    /// The tab in front, as the bar and the sidebar choose it. The library chosen
    /// while it stands on one of its lists goes back to its own page: in the
    /// sidebar, that list is a page beside it, which nothing else leads out of.
    private var tabChosen: Binding<TabSelection> {
        Binding(get: { selectedTab }, set: { tab in
            if tab == .library, libraryStandsOn != nil, pillPlacement.sidebarEdge > 0 { libraryLeavesList += 1 }
            selectedTab = tab
        })
    }

    /// Whether the tabs stand in an iPad's sidebar in the dark.
    private var hasDarkSidebar: Bool { colorScheme == .dark && TabSelection.standAtTop(in: sizeClass) }

    private var tabs: some View {
        TabView(selection: tabChosen) {
            Tab(value: TabSelection.home) {
                HomeScreen(
                    widgetRoute: $homeRoute,
                    widgetOwner: widgetOwner,
                    onShowSeries: { request in
                        seriesMode = request
                        selectedTab = .library
                    },
                    onShowLibrary: { request in
                        libraryMode = request
                        selectedTab = .library
                    },
                    onShowNews: { selectedTab = .news },
                    onScan: { showAddSheet = true },
                    onScanShelf: openShelf,
                    onScanCapture: { begin(.photo($0)) }
                )
                .modifier(TabPage(tab: .home))
            } label: {
                TabSelection.home.title(isWhite: hasDarkSidebar)
            }
            Tab(value: TabSelection.library) {
                LibraryTab(
                    onAdd: { showAddSheet = true },
                    libraryRequest: $libraryMode,
                    seriesRequest: $seriesMode,
                    onLists: { libraryLists = $0 },
                    onStandsOn: { libraryStandsOn = $0 },
                    leavesList: libraryLeavesList
                )
                .modifier(TabPage(tab: .library))
            } label: {
                TabSelection.library.title(isWhite: hasDarkSidebar)
            }
            Tab(value: TabSelection.news) {
                NewsScreen(onShowFriend: { friendId in
                    friendRequest = friendId
                    selectedTab = .friends
                })
                .modifier(TabPage(tab: .news))
            } label: {
                TabSelection.news.title(isWhite: hasDarkSidebar)
            }
            // The friends took the search's place; the search waits, hidden,
            // until it finds a new home.
            Tab(value: TabSelection.friends) {
                FriendsScreen(
                    received: received,
                    invitationsAsked: invitationsAsked,
                    friendRequest: $friendRequest,
                    welcomedFriend: $welcomedFriend
                )
                .modifier(TabPage(tab: .friends))
            } label: {
                TabSelection.friends.title(isWhite: hasDarkSidebar)
            }
            .badge(received.waiting.count)
            Tab(
                TabSelection.scan.label,
                systemImage: TabSelection.scan.symbol,
                value: .scan,
                role: TabSelection.scanRole
            ) {
                // Never rendered: the selection is handed back before this
                // appears. The cover owns the camera.
                Color.clear
            }
            .hidden(TabSelection.addFloats(in: sizeClass))
        }
        .modifier(SidebarStyle(
            placement: pillPlacement,
            lists: $libraryLists,
            selected: selectedTab == .library ? libraryStandsOn : nil,
            onOpen: open
        ))
        // The bar folds away while a page scrolls down and comes back on the
        // way up, as in Vinarium.
        .tabBarMinimizeBehavior(.onScrollDown)
        // The title playing floats over the bar, and slides between the active
        // tab and the scan button when the bar folds away, as in Music.
        .modifier(PlayerAccessorySlot(player: player, placement: pillPlacement) {
            PlayerAccessoryScreen(onOpen: { pillPlacement.isPlayerOpen = true })
                // Under the player while it is open, so the sheet lands on
                // it when it shrinks back.
                .opacity(pillPlacement.isPlayerOpen ? 0 : 1)
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: {
                    pillPlacement.frame = $0
                }
        })
        // Under the player while it is open.
        .modifier(ArrivalFloat(
            arrivals: arrivals,
            desk: desk,
            pages: pages,
            zoom: floatZoom,
            onOpen: open,
            onPageClosed: finishPage,
            player: player,
            pillPlacement: pillPlacement
        ))
        // Over the covers floating in the same corner, which its panel covers.
        .modifier(AddCorner(
            isAdding: showAddSheet,
            onAdd: {
                pendingSource = nil
                showAddSheet = true
            },
            onClose: { showAddSheet = false },
            onClosed: actOnPendingSource
        ) {
            addSheet(onClosePanel: { showAddSheet = false })
        })
        // Not a system sheet: pulled down, the player follows the thumb whole,
        // then goes back into its pill, as in Music.
        .overlay {
            if pillPlacement.isPlayerOpen {
                PlayerSheet(pillFrame: pillPlacement.frame, coverURL: player.title?.coverURL, onClosed: closePlayer) {
                    PlayerScreen(onOpenBook: { pendingPlayerBook = $0 })
                } backdrop: {
                    PlayerBackdrop(coverURL: player.title?.coverURL)
                } pill: {
                    Group {
                        if PlayerPillPlacement.floats(in: sizeClass) {
                            PlayerCapsuleScreen(onOpen: {}, onOpenBook: { _ in })
                        } else {
                            PlayerAccessoryScreen(onOpen: {})
                        }
                    }
                    .glassEffect(.regular, in: .capsule)
                }
                .environment(player)
            }
        }
        // The shelf books the AI is bringing in, counted over the tab bar
        // whatever tab is open; raised further over the player's pill.
        .modifier(AIImportPill(player: player, pillPlacement: pillPlacement))
        .environment(\.playerBookRoute, playerBookRoute)
        .environment(\.playerPillPlacement, pillPlacement)
        .environment(\.activeTab, selectedTab)
        // « Signaler une erreur » sends for real once inside the app.
        .environment(\.dataReporter, .live)
        // A book page starts a title from here.
        .environment(player)
    }

    /// The player gone back into its pill: the book its three dots asked for
    /// opens on the tab in front.
    private func closePlayer() {
        pillPlacement.isPlayerOpen = false
        if let bookID = pendingPlayerBook {
            playerBookRoute.open(bookID, on: selectedTab)
        }
        pendingPlayerBook = nil
    }

    /// Leaves a scan the way its reader asked. An answer that comes back after
    /// they closed it leads nowhere: the desk no longer knows the scan.
    private func leave(_ scan: ScanSession, by exit: ScanScreen.Exit) {
        switch exit {
        // A book on its way in still lands: closed then, the review waits for
        // the answer rather than letting a refusal go unsaid.
        case .close: if scan.isSaving { desk.putAway(scan.id) } else { desk.close(scan.id) }
        case .typeTitle: if desk.close(scan.id) { afterScan = .typeTitle }
        case .putAway: desk.putAway(scan.id)
        case let .open(page): if desk.putAway(scan.id) { afterScan = .open(page) }
        case let .awaitEdition(draft, format):
            // Looked up on the web, up to fifteen seconds: the reader goes
            // back where they were, the cover floating until it is in.
            // Closed once that cover is there, for its page to shrink into.
            guard desk.open?.id == scan.id else { return }
            Task {
                await arrivals.add(draft, format: format, from: scan.id.uuidString) { desk.close(scan.id) }
            }
        // The reader stays where they were: the cover says it, and opens it.
        case let .added(book): Task { await desk.land(.book(book), from: scan.id) }
        case let .wished(wish): Task { await desk.land(.wish(wish), from: scan.id) }
        }
    }

    /// The scan open, written back by the system alone: its page pulled down,
    /// which puts the review away as the bar's button does.
    private var openScan: Binding<ScanSession?> {
        Binding(get: { desk.open }, set: { if $0 == nil, let scan = desk.open { desk.putAway(scan.id) } })
    }

    /// Where a scan leads once closed.
    private enum AfterScan {
        /// Nothing was recognized: the add sheet, on its title field.
        case typeTitle
        /// The Library, on the page of what the reader keeps of the book.
        case open(LibraryDestination)
    }

    /// Closes one shelf import, and that one alone: an answer that comes back
    /// after the reader closed it does not close the one opened since.
    private func close<Start: Identifiable>(
        _ cover: Binding<Start?>, opened: Start, then next: AfterScan? = nil
    ) {
        guard cover.wrappedValue?.id == opened.id else { return }
        afterScan = next
        cover.wrappedValue = nil
    }

    /// The scan's cover has gone: what it was closed for. After the cover,
    /// never during: two presentations fight, and a page pushed on a hidden tab
    /// while the cover slides away and the tabs switch is the likely cause of a
    /// wishlist once left blank.
    private func finishScan() {
        // What was shared while the scan was open waited for its turn.
        guard let next = afterScan else { return takeSharedIntake() }
        afterScan = nil
        switch next {
        case .typeTitle:
            addSheetTypesTitle = true
            showAddSheet = true
        case let .open(page): open(page)
        }
    }

    /// A page of the Library tab, over its shelves, as the home opens it.
    private func open(_ page: LibraryDestination) {
        libraryMode = LibraryRequest(opens: page)
        selectedTab = .library
    }

    /// Starts a scan. A book page taken up again meanwhile, while a photo came
    /// down, is put away first: one full screen at a time.
    private func begin(_ start: ScanScreen.Start) {
        guard pages.open != nil else { return desk.begin(start) }
        afterPage = start
        pages.putAwayOpen()
    }

    /// The book page's cover has gone: the scan that waited for it, or what was
    /// shared while it was open.
    private func finishPage() {
        guard let start = afterPage else { return takeSharedIntake() }
        afterPage = nil
        desk.begin(start)
    }

    /// The add sheet, where no large plus opens up into it: a phone, or an
    /// iPad's narrow window.
    private var addSheetPresented: Binding<Bool> {
        Binding(
            get: { showAddSheet && !TabSelection.addFloats(in: sizeClass) },
            set: { showAddSheet = $0 }
        )
    }

    private func addSheet(onClosePanel: (() -> Void)?) -> some View {
        AddBookSheet(
            searchTitle: ScanClient.live.searchTitle,
            focusesTitle: addSheetTypesTitle,
            onClosePanel: onClosePanel,
            onChoose: choose
        )
    }

    private func choose(_ source: AddBookSource) {
        pendingSource = source
        showAddSheet = false
    }

    /// A shelf in one photo, from the add sheet or the empty home. A free
    /// reader meets the offer that explains it rather than the camera.
    private func openShelf() {
        if subscriptions.isPremium == false {
            shelfPaywall = true
        } else {
            shelfStart = ShelfStart(start: .camera)
        }
    }

    /// The sheet is gone: open what it chose.
    private func actOnPendingSource() {
        addSheetTypesTitle = false
        guard let source = pendingSource else { return }
        pendingSource = nil
        switch source {
        case .camera: begin(.camera)
        // Unknown until the store has loaded: the flow opens, and the server's
        // PREMIUM_REQUIRED brings the offer up for a free reader all the same.
        case .shelf: openShelf()
        case let .photo(data): begin(.photo(data))
        case .library: showPhotoPicker = true
        case let .title(title): begin(.title(title))
        }
    }
}

/// In light, a page scrolled under the bar fades into a hard edge: the soft
/// one left the text readable under the time and the back button, two lines
/// over each other (a tester's recording, 2026-12-11). In dark the covers'
/// colours run up under the bar, and the soft edge stays. A page that sets
/// its own edge (the bars that scroll away) keeps it. An iPad's tabs float
/// over the page on their own glass, and nothing is drawn behind them: hidden
/// here, no page could draw it, so only while the tabs are in the bar.
private struct LightBarEdge: ViewModifier {
    let placement: PlayerPillPlacement
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        // One view either way: a switch of appearance must not rebuild the
        // tabs and lose where the reader stands.
        content
            .scrollEdgeEffectStyle(colorScheme == .light ? .hard : .automatic, for: .top)
            .scrollEdgeEffectHidden(TabSelection.fillBar(in: sizeClass, placement), for: .top)
    }
}

/// On an iPad, the tabs open into a sidebar, as Music's do: the four tabs, the
/// library's lists under them, the reader at the foot. A list is a row, never a
/// tab: it opens inside the library, and its row takes the selection.
/// As tabs of a section, the system adds that section to the bar as soon as one
/// is chosen, and pushes « Amis » out of it. A phone keeps its bar, and so does
/// the unfolded Duo.
private struct SidebarStyle: ViewModifier {
    let placement: PlayerPillPlacement
    @Binding var lists: [LibraryList]
    let selected: LibraryList?
    let onOpen: (LibraryDestination) -> Void
    @State private var sidebar = SidebarHandle()
    @Environment(\.colorScheme) private var colorScheme

    func body(content: Content) -> some View {
        // Never switches while the app runs: an iPad stays one.
        if UIDevice.current.userInterfaceIdiom == .pad {
            content
                .tabViewStyle(.sidebarAdaptable)
                .onGeometryChange(for: Bool.self) { $0.size.width > $0.size.height } action: {
                    placement.isWindowWide = $0
                }
                .tabViewSidebarFooter {
                    SidebarLists(lists: lists, selected: selected) {
                        onOpen($0.destination)
                        if !placement.isSidebarBeside { sidebar.close() }
                    }
                    .reaches(sidebar, holdsSelection: selected != nil)
                }
                // The sidebar may open before the library: it takes the lists
                // offered last or, the very first time, asks for them.
                .task {
                    if let last = LibraryShelvesViewModel.listsLastOffered() {
                        lists = last
                    } else if let shelves = try? await LibraryClient.live.shelves(ShelvesView()) {
                        lists = shelves.lists
                    }
                }
                .tabViewSidebarBottomBar {
                    SidebarSettingsButton()
                        // The system leaves this foot in the ink it opened with
                        // when the appearance changes under it.
                        .environment(\.colorScheme, colorScheme)
                        .modifier(SidebarEdgeReport(placement: placement))
                }
        } else {
            content
        }
    }
}

/// Says how far the sidebar comes over the page, told from its foot: the system
/// says it nowhere. Opened again, the sidebar shows the same foot in the same
/// place, which changes no geometry: the place is kept, and said again.
private struct SidebarEdgeReport: ViewModifier {
    let placement: PlayerPillPlacement
    @State private var edge: CGFloat = 0
    @State private var isShown = false

    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).maxX } action: { edge = $0 }
            .onAppear { isShown = true }
            .onDisappear { isShown = false }
            .onChange(of: isShown ? edge : 0, initial: true) { _, edge in placement.sidebarEdge = max(0, edge) }
    }
}

/// The large plus in an iPad's corner, over every tab, where the bar holds no
/// entry to add a book, and the panel it opens up into. It leaves while
/// something is typed on a page, whose field and its send button may stand in
/// that corner.
struct AddCorner<Panel: View>: ViewModifier {
    /// The panel is open: its own title field leaves the button alone.
    var isAdding = false
    var onAdd: () -> Void = {}
    var onClose: () -> Void = {}
    var onClosed: () -> Void = {}
    @ViewBuilder let panel: () -> Panel
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var isTyping = false

    func body(content: Content) -> some View {
        content.overlay {
            ZStack {
                if TabSelection.addFloats(in: sizeClass), !isTyping || isAdding {
                    AddPanel(isOpen: isAdding, onAdd: onAdd, onClose: onClose, onClosed: onClosed, content: panel)
                        .transition(.scale(scale: 0.9, anchor: .bottomTrailing).combined(with: .opacity))
                }
            }
            .animation(.smooth, value: sizeClass)
            .animation(.smooth, value: isTyping)
        }
        .onReceive(TypingNotice.publisher) { starts in
            // The button stands on an iPad alone: a phone has nothing to redraw.
            if UIDevice.current.userInterfaceIdiom == .pad { isTyping = starts && !isAdding }
        }
    }
}

enum TypingNotice {
    /// Whether a field takes or leaves the typing, one line or several. The
    /// keyboard's own notices say nothing with a physical one attached.
    static var publisher: some Publisher<Bool, Never> {
        let center = NotificationCenter.default
        return Publishers.Merge4(
            center.publisher(for: UITextField.textDidBeginEditingNotification).map { _ in true },
            center.publisher(for: UITextView.textDidBeginEditingNotification).map { _ in true },
            center.publisher(for: UITextField.textDidEndEditingNotification).map { _ in false },
            center.publisher(for: UITextView.textDidEndEditingNotification).map { _ in false }
        )
    }
}

/// What every tab's pages are given: the tab they live under, and room at
/// their foot for the large plus and the player's capsule floating over them.
struct TabPage: ViewModifier {
    let tab: TabSelection
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var footRoom: CGFloat { TabSelection.addFloats(in: sizeClass) ? FloatingAddButton.clearance + 16 : 0 }

    func body(content: Content) -> some View {
        content
            .modifier(PlayerCapsuleFloat())
            .environment(\.pageFootRoom, footRoom)
            .environment(\.hostTab, tab)
    }
}

/// Reads the arrivals, the scans and the book pages put away in its own modifier, so a cover
/// that comes or goes does not redraw every tab.
private struct ArrivalFloat: ViewModifier {
    @Bindable var arrivals: WishlistArrivals
    let desk: ScanDesk
    let pages: BookPageDesk
    let zoom: Namespace.ID
    let onOpen: (LibraryDestination) -> Void
    let onPageClosed: () -> Void
    let player: AudiblePlayer
    let pillPlacement: PlayerPillPlacement
    @State private var opened: AwaitedEdition?
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// Over the tab bar, or over the player's pill while it sits on the bar:
    /// the covers come down with it when the bar folds. Over the large plus
    /// where an iPad draws it.
    private var bottomPadding: CGFloat {
        if TabSelection.addFloats(in: sizeClass) { return FloatingAddButton.clearance + 16 }
        return pillPlacement.isOverBar(of: player) ? 126 : 61
    }

    /// What just landed in front, then the reviews and the book pages waiting
    /// for the reader, the latest first, then what the server works on. The one
    /// open is among them, under its own page, for the page to shrink into.
    private var items: [FloatingCovers.Item] {
        let reviews = [desk.open].compactMap(\.self).filter(\.isReviewing) + desk.paused
        let waiting = reviews.compactMap { review in review.floating.map { (at: review.frontedAt, item: $0) } }
            + ([pages.open].compactMap(\.self) + pages.paused).map { (at: $0.frontedAt, item: $0.floating) }
        return arrivals.items.filter(\.state.isAdded).map(\.floating)
            + desk.landings.map(\.floating)
            + waiting.sorted { $0.at > $1.at }.map(\.item)
            + arrivals.items.filter { !$0.state.isAdded }.map(\.floating)
    }

    private func tap(_ id: FloatingCovers.Item.ID) {
        if let arrival = arrivals.items.first(where: { $0.id == id }) {
            switch arrival.state {
            case .searching: break
            case .failed: Task { await arrivals.retry(id) }
            case let .added(edition):
                arrivals.dismiss(id)
                opened = edition
            }
        } else if let landing = desk.landings.first(where: { $0.id.uuidString == id }) {
            desk.dismiss(landing.id)
            onOpen(landing.landed.page)
        } else if desk.open != nil || pages.open != nil {
            // One full screen at a time.
        } else if let scan = UUID(uuidString: id) {
            desk.resume(scan)
        } else {
            pages.resume(id)
        }
    }

    private func dismiss(_ id: FloatingCovers.Item.ID) {
        arrivals.dismiss(id)
        pages.dismiss(id)
        if let scan = UUID(uuidString: id) { desk.dismiss(scan) }
    }

    /// The page open, written back by the system alone: pulled down, which puts
    /// it away as the bar's button does.
    private var openPage: Binding<PutAwayPage?> {
        Binding(get: { pages.open }, set: { if $0 == nil { pages.putAwayOpen() } })
    }

    func body(content: Content) -> some View {
        content
            // Over the tab in front, whatever page it holds: closed, the reader
            // is back on it. Here rather than beside the scan's, under what the
            // tabs are given: the player, the reports.
            .fullScreenCover(item: openPage, onDismiss: onPageClosed) { page in
                NavigationStack { page.page }
                    .id(page.id)
                    .environment(\.detailClosing, .pane { pages.close(page.id) })
                    .environment(\.takenUpPage, page.id)
                    .navigationTransition(.zoom(sourceID: page.id, in: zoom))
            }
            // A sheet, not a push: the tab in front may hold any page by now,
            // and closing this one leaves the reader on it.
            .sheet(item: $opened) { edition in
                NavigationStack { AwaitedEditionScreen(edition: edition) }
            }
            .overlay(alignment: .bottomTrailing) {
                FloatingCovers(
                    items: items,
                    // Upright, a fourth would cover the width of a mini.
                    lined: pillPlacement.isWindowWide ? 4 : 3,
                    zoom: zoom, onTap: tap, onDismiss: dismiss
                )
                .padding(.trailing, 21)
                .padding(.bottom, bottomPadding)
                .animation(.smooth, value: bottomPadding)
                .ignoresSafeArea(.keyboard)
            }
            .alert(
                "Ajout impossible",
                isPresented: Binding(
                    get: { arrivals.retryError != nil },
                    set: { if !$0 { arrivals.retryError = nil } }
                )
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(arrivals.retryError ?? "")
            }
    }
}

private extension WishlistArrival {
    var floating: FloatingCovers.Item {
        let (caption, mark): (String, FloatingCovers.Item.Mark) = switch state {
        case .searching: (String(localized: "Recherche…"), .working)
        case .failed: (String(localized: "Réessayer"), .failed)
        case .added: (String(localized: "Dans la liste d'envies"), .added)
        }
        return FloatingCovers.Item(
            id: id, cover: edition.cover, caption: caption, mark: mark, isDismissable: isDismissable
        )
    }
}

private extension ScanDesk.Landing {
    var floating: FloatingCovers.Item {
        let caption = switch landed {
        case .book: String(localized: "Dans la bibliothèque")
        case .wish: String(localized: "Dans la liste d'envies")
        }
        return FloatingCovers.Item(id: id.uuidString, cover: landed.cover, caption: caption, mark: .added)
    }
}

private extension PutAwayPage {
    var floating: FloatingCovers.Item {
        // Its own key: the same French opens a friend's page, "View profile".
        FloatingCovers.Item(
            id: id, cover: cover,
            caption: String(localized: "Voir la fiche (livre)", defaultValue: "Voir la fiche"),
            showsCaption: false
        )
    }
}

private extension ScanSession {
    /// Kept while its book is being saved: it lands on this very cover.
    var floating: FloatingCovers.Item? {
        let (caption, mark): (String, FloatingCovers.Item.Mark) = if isSaving {
            (String(localized: "Ajout…"), .working)
        } else if hasFailed {
            (String(localized: "Réessayer"), .failed)
        } else {
            (String(localized: "À vérifier"), .none)
        }
        return cover.map {
            FloatingCovers.Item(
                id: id.uuidString, cover: $0, caption: caption, mark: mark, isDismissable: !isSaving,
                closingQuestion: String(localized: "Supprimer ce scan ?")
            )
        }
    }
}

/// Reads `AIImport.shared` in its own modifier so each book the AI prepares
/// only updates the pill instead of invalidating `ContentView.body` and every
/// tab screen.
private struct AIImportPill: ViewModifier {
    let player: AudiblePlayer
    let pillPlacement: PlayerPillPlacement

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var bottomPadding: CGFloat {
        if player.title != nil, PlayerPillPlacement.floats(in: sizeClass) { return FloatingAddButton.clearance + 12 }
        return pillPlacement.isOverBar(of: player) ? 120 : 64
    }

    func body(content: Content) -> some View {
        content.generatingPill(
            AIImport.shared.isRunning,
            label: AIImport.shared.label,
            bottomPadding: bottomPadding
        )
    }
}

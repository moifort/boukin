# iOS Guide

How the Boukin app is built: where a file goes, what a view may do, how a screen loads, pages,
caches and refreshes, and how it is checked. Transposed from Vinarium's `docs/ios-guide.md`,
then narrowed where Boukin decided differently.

The rules here are the target. Code written before them still diverges (see
[Known divergences](#known-divergences)); new code follows the guide, and a screen is brought
in line when it is next touched, one domain at a time — never a big-bang rewrite.

## Stack

- **SwiftUI**, iOS 26 deployment target, **Swift 6** strict concurrency
- **Apollo iOS** — typed GraphQL operations, generated into `Generated/GraphQL/` (never edited)
- **Firebase Auth** (Sign in with Apple), **Sentry** — production builds only: never in Debug
  (Xcode, simulator, the e2e nights, the showcase), and of the Release builds only those the
  App Store sold (`DistributionChannel`): TestFlight never reports. Firebase Analytics is off in
  Debug and for UI-test runs (`startAnalytics`). The test accounts sign in only in Debug + E2E
  builds, so they emit neither.
- Xcode `fileSystemSynchronizedGroups`: a new file is picked up without touching the project

## The one rule

**A view is either pure or connected, and its name says which.**

- **Pure** — receives values and actions, draws them. No API call, no `.task` that fetches, no
  `.shared` singleton, no `NotificationCenter`. Renders in a `#Preview` from fixtures alone.
  Everything under `components/`, `Shared/Components/` and `Shared/Book/` is pure, and
  `scripts/check-ios-components.ts` fails the iOS build when it is not.
- **Connected** — the `{Feature}Screen` at the root of a feature. It owns the ViewModel, the
  `.task`s, the change notices, the navigation and the sheets, and hands values and actions to
  its `Page`. It draws nothing of its own.

Everything else in this guide follows from that line. It is what makes a screen checkable
without a server, and a ViewModel testable without a network.

## Layout

```
ios/Boukin/
├── BoukinApp.swift, ContentView.swift
├── Generated/GraphQL/                 Apollo output, never edited
├── Shared/
│   ├── Components/
│   │   ├── atoms/                     RatingStars, LanguageTag, AsyncButton…
│   │   ├── molecules/                 LabeledInfoRow, SeriesLinkRow, LoadMoreRow, EmptyState…
│   │   ├── organisms/                 BookCover, BookRow, CoverTile, ShelfMosaic: take a Book
│   │   └── styles/                    label styles, colours, view modifiers
│   ├── Book/                          the book page's parts, shared by every book screen
│   ├── Platform/                      UIKit wrappers: CameraView, CameraPicker, AmazonSignInWebView…
│   ├── Shell/                         the app around the tabs: LaunchCurtain, UpdateRequiredView…
│   └── GraphQLClient.swift, SnapshotCache.swift, CursorPage.swift, DataChanges.swift…
└── Features/{Domain}/                 Discover, Series, Authors, Friends, Library, Book, Scan…
    ├── {Feature}Screen.swift          connected: ViewModel, tasks, navigation, sheets
    ├── {Feature}ViewModel.swift       state + actions, init(client:)
    ├── {Domain}Client.swift           struct of async closures, .live and .preview
    ├── {Domain}API.swift              GraphQL operations → app models
    ├── {Domain}Models.swift           Sendable app models
    ├── {Domain}Fixtures.swift         preview and test data
    └── components/
        ├── organisms/                 sections, strips, cards, forms
        └── pages/                     a whole screen, pure
```

**Domains follow the business**, not the tabs: a domain owns its models, its API, its client
and its components. A component another domain needs is imported from its domain, not copied.

**Atoms and molecules live only in `Shared/`.** A domain holds organisms and pages. The levels
exist to find a component, not to argue about one: a component small enough to be an atom is
almost always free of business meaning, and then it belongs to the design system. One that
carries business meaning is an organism of its domain.

| Level | Where | Receives | Examples |
|---|---|---|---|
| Atom | `Shared/Components/atoms/` | Primitives | `RatingStars`, `LanguageTag` |
| Molecule | `Shared/Components/molecules/` | Primitives, atoms | `LabeledInfoRow`, `LoadMoreRow` |
| Organism | `Features/{D}/components/organisms/` | An `Item` or a domain model, actions | `AwardWinnersStrip`, `SagaReleasesSummary` |
| Page | `Features/{D}/components/pages/` | Values, bindings, one action handler | `HomePage`, `DiscoverPage` |
| Screen | `Features/{D}/{F}Screen.swift` | Owns the ViewModel | `HomeScreen`, `DiscoverScreen` |

**Platform wrappers** (`UIViewControllerRepresentable` around a camera, a mail composer, a
contact picker, a web view) are not design components: they live in `Shared/Platform/`, and a
page receives what they produce, never the wrapper's own state.

**Naming carries the category.** `Screen` = connected, `Page` = pure whole screen,
`Section` / `Card` / `Strip` / `Row` / `Tile` = organism or molecule. A file named `…View`
says nothing; new files never use it. The UIKit wrappers in `Shared/Platform` are the exception:
they are named after what they wrap (`MailComposeView`, `AmazonSignInWebView`).

**One component per file**, named after it. A reusable view hidden at the bottom of a
600-line screen file is a view nobody finds. A `private` helper view only that file uses may
stay.

## Screen, page, action

```swift
/// Everything Découvrir's page can ask for.
enum DiscoverAction {
    case openVolume(DiscoveryVolume)
    case stopAwaiting(AwaitedEdition)
    case changeAwardsFormat(ReleaseFormat)
    case refresh
}

struct DiscoverPage: View {
    let feed: DiscoveryFeed
    let isLoading: Bool
    let onAction: (DiscoverAction) async -> Void
    // body: draws feed, calls `await onAction(.stopAwaiting(edition))` from an AsyncButton
}

struct DiscoverScreen: View {
    @State private var viewModel = DiscoverViewModel(client: .live)
    @State private var openVolume: DiscoveryVolume?

    var body: some View {
        DiscoverPage(feed: viewModel.feed, isLoading: viewModel.isLoading) { action in
            switch action {
            case let .openVolume(volume): openVolume = volume
            case let .stopAwaiting(edition): await viewModel.stopAwaiting(edition)
            case let .changeAwardsFormat(format): await viewModel.loadAwards(format)
            case .refresh: await viewModel.load()
            }
        }
        .task { await viewModel.loadOnAppear() }
        .pushesDetail(item: $openVolume) { AnnouncedVolumeScreen(volume: $0) }
    }
}
```

- **One `onAction` per page, over an `enum`.** The screen's `switch` is exhaustive: an action
  added to the page and forgotten in the screen does not compile. A page with a dozen
  `var onX: () -> Void = {}` closures compiles with one left unwired and silently does nothing.
- An organism with one or two actions takes plain closures; the enum is for pages.
- **An action the page waits on is `async`**, awaited through `AsyncButton` /
  `AsyncToolbarButton`, which draw the progress and disable the control while it runs. A page
  whose actions only open or switch something (`HomePage`, `SettingsHomePage`) takes a plain
  `(Action) -> Void`. A tap on a row of an async page sends `Task { await onAction(…) }`: the
  page starts it, the screen does the work.
- A sheet that asks the server for proposals (a vocabulary, merge candidates) receives an
  async loader — `loadVocabulary: () async -> BookVocabulary?` — rather than the client.
- **Navigation state** (which sheet, which pushed destination) lives in the screen. The page
  only says what was tapped.

## Details are pushed, tasks are sheets

What a reader opens to look at — a book, a saga, an author, a release, a friend's book, the
statistics — is a **detail**: it is pushed, never presented as a sheet. A tab's root wraps its
page in `DetailSplit` (`Shared/Platform/DetailPane.swift`): in a compact width (a phone, a
folded iPhone Duo) the detail is pushed over the page, in a regular one (an unfolded Duo) it sits
beside it, as Mail sets a message beside its inbox. One state drives both, so folding with a
detail open pushes it and unfolding sets it back beside the page. Inside a detail, the next one
(the saga of a book, a volume of the saga) is pushed with `.pushesDetail(item:)`, so Back walks
the reader home.

- **A detail screen never owns a `NavigationStack`**: it lives on its opener's. A sheet that
  shows one wraps it in its own.
- **Close follows `\.detailClosing`**, set by whatever opened the screen: a sheet's root and
  the detail column draw a Close button, a pushed screen leaves it to Back. A screen reads it
  for both the button and its own `dismiss()`; a plain `navigationDestination` or link marks
  its destination `.closesAsPushed()`.
- **A book page can be put away** (`Features/Book/BookPageDesk.swift`): its cover floats over the
  app and a tap takes the page up again, three at most. A new book page puts
  `PutAwayToolbarItem()` first of its trailing buttons, and its screen applies
  `.putsAway(id, cover:)` right on the page, before the screens it pushes, handing over a screen
  built anew around the same view model: never a copy of `self`, whose environment stays the old
  one's. Whatever the opener's model holds for that page must outlive the page's pop.
- **Sheets are for tasks** — editing, rating, a note, a scan, the search, the settings, an
  alert's options — and for nothing a reader merely opens.
- **A sheet lower than the screen stands on the opaque grouped grey** (`groupedSheet()`, beside its
  `presentationDetents`), its cells in `secondarySystemGroupedBackground`. Left alone, iOS draws it in
  clear glass and the page's covers show through its rows.

## The iPhone Duo's postures

A view the fold crosses reads its posture with `proxy.foldPosture(isRegular:)`
(`Shared/Platform/FoldPosture.swift`), from the fold's `division` region: `flat` laid open,
`book` partly folded on its side, `laptop` partly folded upright, `single` everywhere else, an
iPad included. Never
branch on the device model, the orientation or the hinge angle.

- **`TwoPages`** lays a screen out as two pages, one each side of the crease — left and right
  as a book, above and below as a laptop, parted by a hairline laid flat — and as one page
  elsewhere. It tells its ancestors through `TwoPagesShownKey`. Used by the camera (viewfinder on
  one page, controls on the other), the shelf checklist (the photo beside the list), a book (what
  it is beside the reader's reading) and a saga (its volumes beside the volume opened).
- **A task moves onto the second page** rather than covering a spread with a sheet: the book's
  edit form takes the reading's page. Elsewhere it stays a sheet, which the system keeps on
  one page.
- **`DetailSplit` follows the posture**: laid flat, a page without a detail keeps the whole
  desk; partly folded like a book, `resting` fills the second page (the book being read, the
  first saga) rather than leaving it blank; like a laptop, the page stands above the crease and
  the detail lies below. `spreads: true` gives an opened detail both pages, for one laid out as
  `TwoPages` itself.
- **Captures**: the simulator cannot be folded from the command line. Laid open, a Debug build
  launched with `-posture book` or `-posture laptop` lays the whole inner screen out as that
  posture.

## The iPad

The app turns every way on the iPad; the iPhone stays in portrait. The orientations are declared in
the project (`UISupportedInterfaceOrientations_iPad`), all four, which is what lets the app do
without `UIRequiresFullScreen`. The reader can put it in a smaller window, where it takes the
phone's layout once the width is compact.

- **A page is the phone's page, wider**: a detail is pushed over it, never set beside it, which stays
  the Duo's.
- **The home and every other view take the phone's components, larger** on an iPad
  (`TabSelection.standAtTop(in: sizeClass)`): the hero covers (`200 pt` in `HomeHeroCarousel`,
  `BookHero`, `SeriesHero`, `FriendReadingHero`, `FriendLastReadHero`, with buttons beside the cover
  in book heroes), the poster rails (`160 pt` in `PosterCover`, `PosterRow`, `NewsPersonTile`,
  `GenrePosters`, `ShareListTile`), the series cards (`275 × 176 pt` in `SeriesCardRail`,
  `NewsSeriesRail`, `SeriesShelfPage`, `PileSeriesPage`, `WishlistSeriesPage`, and
  `SetAsideSeriesPage`), and the large rail cards (`140 pt` cover, `210 pt` tall, `ReadingFeatureCard.largeWidth`
  in `ReadingFeatureCard`, `NewsLargeCard`, `NewsAgendaLead`, `SeriesReleaseCard`), with `largerText()`
  for the words beside a grown cover. On the home, the hero opens the page, the figures sit at its
  foot, and its colours fade out past them. The two columns are the Duo's alone.
- **What repeats gains columns, what is read or pressed keeps its size.** A wide screen is
  `horizontalSizeClass == .regular`, the unfolded Duo included:
  - covers: `gridSize.gridItems(in:isWide:)`, and `footScale(isWide:)` for the mark at their foot;
  - cards: `CardGrid`; rows that open a list: `LinkRowGrid`;
  - a rail of large cards: `SeriesReleaseCard.railWidth`, several in view past 640 pt, none wider than
    `maxRailWidth`, a lone one included;
  - a text, a progress capsule, the player's column: a `maxWidth`, never the page's width;
  - an opening page, a form or a wide button outside a sheet: `readableColumn()`.
- **A page that names itself uses `blankBarTitle()`**, never an empty `.principal` item: the iPad
  keeps its tabs in the middle of the bar, and the item would open a second, blank row.
- **The tabs open into a sidebar** (`SidebarStyle`, `.sidebarAdaptable`): the four tabs, the library's
  lists under « Rayons » (`SidebarLists`), the account at the foot. The bar keeps the same four tabs
  whatever is open. Nothing is said twice: the library page leaves its lists' rows out while the
  sidebar stands beside it (`PlayerPillPlacement.isSidebarBeside`), and a page its avatar while the
  sidebar shows it; both come back once it is closed. Names, symbols and order come from `LibraryList`, what is
  offered from `LibraryShelves.lists`, for the phone's rows and the sidebar alike. A list is a row, never a tab: as a tab
  of a `TabSection`, the system adds the section to the bar once one is chosen, whatever its default
  visibility. A row of the app's own closes the sidebar itself (`SidebarHandle`).
- **A list chosen in the sidebar is a page of the sidebar**, as in Music: its row takes the selection
  from « Bibliothèque » (`SidebarSelection`), it replaces the page without a push, and it draws no Back
  while the sidebar stands beside it (`LibraryShelvesScreen.standsOn`). « Bibliothèque » leads to the
  library's own page. Its Back returns once the sidebar is closed, where nothing else leads out of it.
  The same list opened from a rail of the library page is a push, with its Back.
- **The home starts in the bar's place beside the sidebar** (`HomePage.startsInBar`): the tabs and the
  account are in the sidebar, and the bar holds nothing.
- **The page's name stands in the bar while the sidebar stands beside it** (`TabSelection.fillBar`), a
  tab's own page included: the tabs are in the sidebar and the bar is free. It starts on the page's
  margin, in line with the section titles, or follows the Back button (`standsWithoutBack`). That inset is a
  constant: worked out from where the name stands, it moves what it measures and the page is laid out
  without end. With the tabs in the bar, a tab's
  own page draws no name, which its tab already says, and a page pushed has a large title under the bar
  (`scrollAwayBar`): the tabs leave it no room there, and iOS would send it to an overflow menu.
  That title, brought by a turn or by the sidebar closing, is unfolded by `LargeTitleUnfold`: the system leaves it folded.
- **The selected row is a plate** the system fills with the list's tint under white words: grey in the
  dark (`UIColor.sidebarPlate`), set on the sidebar's own list by `SidebarSelection`. Never a `tint` on the
  tabs: it reaches the symbols, the bar's buttons, the menus and the dialogs, which then look disabled.
  A narrow window has no sidebar. In a window wide enough, the
  sidebar opens beside the page and stays there when a row is chosen; in a narrower one it covers the page
  and closes. The system alone decides which: it is read from where the page starts
  (`PlayerPillPlacement.pageEdge`), never from the window's shape, which a resized window belies.
- **The title playing floats in a capsule** (`PlayerCapsule`), centred in what the sidebar leaves of the
  page and level with the plus, never in the system's slot, which spans the screen. `TabPage` floats
  it over each tab.
- **The open player draws its cover from edge to edge** (`PlayerCoverBleed`), melting at its foot into
  its own blur where the title and the controls stand. A page too short to show most of the cover
  keeps the centred column. Held wide, the cover stands left of the controls instead
  (`coverBeside`), still while the queue rises beside it.
- **The camera turns with the iPad** (`CameraView`, `RotationCoordinator`): its image and the photo
  taken follow the way the screen is held. The iPhone's stay upright.
- **Adding a book is a large plus in the bottom trailing corner** (`FloatingAddButton`, over every tab),
  never an entry of the bar at the top. Pages keep room at their foot for it (`TabPage`), and what else
  floats in that corner, a cover put away, stands above it. The button opens up
  into the panel that holds `AddBookSheet` (`AddPanel`): one piece of glass whose corner stays where the
  button was, and which folds back into it before what was chosen is presented. Never a system sheet,
  which lands in the middle of the page. The button leaves while a page's field is typed in. A narrow
  window has the phone's bar back, with its add entry and its sheet.
- **A page's foot clears what floats over it** (`pageFootRoom`, set once by `TabPage`): it sets the
  navigation stack's own additional safe area, since a `safeAreaPadding` around a stack reaches none
  of its pages. `DetailSplit` applies it (`leavesPageFootRoom`) on its root and on the page it may open
  on; no page adds a margin of its own. **A tab holds no controller beside its stack**: the tab chosen
  again would no longer find the stack to take back to its root.
- **A bar holds two trailing buttons at most, a menu one level.** The tabs take the middle of the bar,
  and iOS folds a third button into an overflow menu, which puts the page's menu inside another. What
  does not fit goes into the page's menu, as « Réduire la fiche » does (`PutAwayMenuButton`).
- **A sheet is as high as what it holds**: `fittedSheet()` on one that scrolls, `fittedToContent()` on
  the content of one that does not. Both take the phone's height beside them (`fittedSheet([.medium])`,
  `phoneDetents`), never a `presentationDetents` that the iPad would read too.
- **Two short sections stand side by side** where the phone stacks them: the tastes and the formats, the
  records and what is left to explore, a suggestion and why it was chosen (`BookHero.aside`), one card
  for each measure of the statistics. The year grids stand open, their marks at the covers' feet, and a
  cover opens its book at once.
- **A list split into books and series opens on two cards** (`ShelfEntryCards`: the pile, the wishlist),
  in place of the phone's rows, each over the blurred colours of a cover it holds, never a flat colour.
- **A page takes the width it is given after a turn.** A view that lays out from a width it measures takes
  it with `frame(minWidth: 0, maxWidth: .infinity)` before measuring: on its own content, the tiles it
  just fixed hold the page as wide as it was. `RotationTests` turns every screen both ways; a new screen
  joins its `Screen` list. Seen by hand too: each changed screen wide, then upright, then wide.
- **The covers put away stand in a row** from the trailing corner (`FloatingCovers`), never stacked:
  three at most upright, four held wide, each with a cross in its corner.
  The cross asks first when closing loses something (`closingQuestion`: a scan to check).
- **The action a page is opened for stays in the bar** (`keptInBar()`): beside the tabs, a mini and an
  11 inches hold two buttons, and iOS folds the others into the overflow menu.
- **Copy says « appareil », never « iPhone »**, for the device the app runs on.
- **A pager whose pages follow its width puts its page back itself** (`PageHeldWhenResized`, the home's
  carousel): a tab that returns after a rotation goes through two widths in one pass, and
  `scrollPosition(id:)` settles on the first alone. A `viewAligned` rail realigns on its own.
- **Three widths cover the range upright**: 744 pt (mini), 820 pt (11 inches), 1032 pt (13 inches). A
  grid's minimum is checked at the three. Held wide, the mini is the tight one: 744 pt tall, and
  about 850 pt wide beside the sidebar.

## Primitive-first leaves

Atoms and molecules take primitives — `String`, `Int?`, `Date?`, `Bool`, a logic-free enum,
closures — never a domain struct. An organism may take a domain model: it is the mapping
boundary, and the children it draws get primitives. When a component needs more than about
five parameters, it declares a nested `Item` and the screen or the organism builds it.

## ViewModel and client

```swift
struct DiscoverClient: Sendable {
    var feed: @Sendable () async throws -> DiscoveryFeed
    var awards: @Sendable (ReleaseFormat) async throws -> [AwardSection]
    var stopAwaiting: @Sendable (AwaitedEdition.ID) async throws -> Void
}

extension DiscoverClient {
    static let live = DiscoverClient(
        feed: { try await DiscoverAPI.feed() },
        awards: { try await AwardsAPI.sections(format: $0) },
        stopAwaiting: { try await AwaitedAPI.stop(id: $0) }
    )
    static let preview = DiscoverClient(
        feed: { .preview },
        awards: { _ in AwardSection.previews },
        stopAwaiting: { _ in }
    )
}

@MainActor @Observable
final class DiscoverViewModel {
    init(client: DiscoverClient) { … }
}
```

- **A struct of closures, not a protocol.** No mock class to write: a test builds the client
  it needs inline, overriding one closure.
- The ViewModel is `@MainActor @Observable`, state is `private(set)`, errors go through
  `reportError()`.
- `{Domain}API` stays the only place that touches Apollo types. The client is a thin seam over
  it, so the ViewModel never sees a generated type.
- **Business logic leaves the views.** "Look the book up, then add it" exists once, as a
  client call or a function in the domain, and every screen that adds a book reaches it
  through an action. Formatting a line (`authorLine`, a release date phrase) is a pure function
  on the model, testable without a view.
- **No singleton read in a component.** `PushRegistrar`, the Audible and Kindle background
  syncs, `LibraryPreparation` are read by the screen and passed down as values, or injected
  through `@Environment` by the app.

## Loading

**Every network call shows that it runs**, except a refresh over content already on screen.

- A list or page with nothing yet shows a `ProgressView` in its body, never full screen over
  the chrome.
- A button that triggers a mutation shows its progress and is disabled while it runs
  (`AsyncButton`, `AsyncToolbarButton`).
- The launch shows `LaunchCurtain`, held until `AuthRoot` has something settled behind it.
- **A tap navigates at once.** Tapping a cover, a row or a link pushes the page in the same
  frame, with what the list already knows (cover, title) and a loader for the rest; the page
  loads itself, nothing is awaited before the push. A tap that seems to do nothing is a bug.

### Failures

- **Over content already on screen, a failure says nothing.** The rows stay as they were;
  replacing a good library with an empty one because a refresh failed reads as data loss. The
  error is still reported to Sentry.
- **Over an empty screen**, `EmptyState.failure(title, message:, retry:)`.
- **Every screen that loads is pullable**, empty or not: `.refreshable` is the retry.
- A cancellation is not a failure: check `isCancellation(error)` and return.

## Snapshots: screens that reopen on what they showed

**Every screen that loads from the server opens on its content, never on a loader.** It draws what
it showed last at once, refreshes in the background, and whatever changed animates into place: a
new screen is built this way from its first commit. A loader only ever shows on a first open, with
nothing on disk yet. It keeps what it showed last on disk,
through `SnapshotCache<Value>` (`Shared/SnapshotCache.swift`), in the one `snapshots/` folder
of the caches directory.

- **Read synchronously in the ViewModel's `init`**, before any request, so the screen is
  readable on its first frame.
- **Written after each successful load**, off the main actor (`Task.detached { cache.write(…) }`).
- **One file per view and filter** (`library-shelves-<format>-<genre>-<subgenre>`): switching view shows that
  view's last rows at once, refreshed silently.
- **Never more than the first page** in a file, whatever depth the list was scrolled to.
- **Versioned.** Bump `version` whenever the cached type changes shape; an older file is
  ignored, never decoded into something that no longer means the same thing.
- **The refresh that follows draws nothing**: the answer is assigned inside
  `withAnimation(rows.isEmpty ? nil : .smooth)`, so rows slide in place, and a figure that moves
  rolls (`.contentTransition(.numericText())`). A first fill over an empty screen is not animated.
- **Cleared** by `SnapshotCaches.clear()` at sign-out and account deletion: the next account
  never reads the previous one's library.
- **Not for data worthless when stale**: a quota, a subscription state, an invitation code.

Screens on snapshots today: Home (dashboard, releases, friends' favourites, discoveries),
Actualités (feed, releases, the year's counts), the Library's entry screen and its series screen,
every shelf opened from a Library rail (Récemment, the pile and Toute la pile, the books read, the
favourites, the books given up on, Tous les livres — one file per shelf, view and pill), the
Authors, Narrators and Influencers lists and the Prochaines sorties over the first two, Discover
(feed, awards, discoveries), Shared, a friend's profile, a friend's page (one file per friend, its friends
rail included; with no file yet, it opens on the friend's row of the Amis tab), the wishlist and the pile's wishlist rail (one
`SnapshotCache.wishlist` file, written by whichever loaded last), and the detail pages — a book, a saga (one file per shelf: the reader's or a
friend's), an author, a narrator, a friend's book — one file per key, dropped with `forget()` when
the thing is deleted. Also the statistics page (the years up to « Voir plus », and its cover wall
drawn once, kept as images beside the snapshots and keyed by its covers and size), the genres
read, a friend's Livres (one file per friend and filter) and Séries, and the release notes (one
file per language).
A refresh that fails over a snapshot on screen is reported, never shown.

**The people already named on a book** (`Features/People/`) are the one snapshot no screen owns:
`KnownPeople` lives in `AuthRoot` and reaches the sheets that ask for a name through the
environment, and to every place that draws a name with a face (a book's « Commentaires », the
wishlist's « Conseillés »): `avatar(of:)` answers the face the shortcut wears, so the two never
differ. A cover's pill asks `pillFace(of:)` instead, which gives an account its picture too: a
bubble reads that one from the account's page, a pill has nowhere else to look, and the page hands
back the picture it finds or the reader picks (`keepPicture`). One file per account; the server is
asked behind it each time a sheet shows them, and once a session by a page that draws one
(`recognize`), again once an account's picture link is old enough to have expired. The portrait of a
contact picked for a name is kept in that file and never sent: the server knows a name, not a photo.

## Home Screen widgets

The module of the `BoukinWidgets` target stays `ShioriWidgets` (`PRODUCT_MODULE_NAME`): App Intents
records the style chosen for a placed widget under the module's name. Never rename it.

`BoukinWidgets` embeds five WidgetKit configurations. The reading widget has
one layout per size and switches between pages and playback. It and the large
overview follow the first entry in the dashboard’s activity order. A newer
local listening position can take precedence until the next dashboard fetch.
Restoring a paused player does not change the order. The other small widgets
and the large widget have two styles each. Text over artwork uses permanent blur.

`WidgetCore` belongs to both targets. The app writes atomic snapshots to
`Library/Caches/BoukinWidgets` in `group.com.polyforms.shiori.app`. The snapshots
contain text and resized covers. Authentication and signed URLs stay in the app.
`WidgetPublisher` refreshes after home and player changes and clears the snapshots
when the account changes. Only an installed statistics widget requests the monthly
counts and the eighteen most recent covers through `WidgetReadingYear`.

The app handles `shiori://widget/` links after authentication. Audio intents
run in the app process and use the same player as the listening screen.
The pile's shuffle offset lives in the group defaults.

Debug launch arguments `widgets-reading`, `widgets-audio`, `widgets-stats` and
`widgets-large` render the widget views with gallery samples. Add `widgets-light`
or `widgets-empty` for the other states. These previews leave the shared shelf alone.
Check the installed extension separately in the system widget gallery.

Archive signing uses the `Shiori Widgets App Store` profile for
`com.polyforms.shiori.app.widgets` with the same app group as the app. The upload
workflow installs it from the base64 GitHub secret `IOS_WIDGETS_PROVISION_PROFILE`.

## Covers

`CoverImages` (`Shared/CoverImages.swift`) caches covers in memory and on disk, **keyed by
what the image is, not by its URL**: a photographed cover comes through a URL signed for one
hour, so the key drops the `X-Goog-*` query items.

- Memory holds each cover decoded at the size it is drawn (`maxPixelSize`), capped at 200 MB
  of decoded bytes; disk holds it as served, in `covers/` of the caches directory.
- `cached(_:)` is synchronous, so a row redrawn with a fresh link shows its cover on its first
  frame.
- A download, once started, runs to the end even if its tile scrolls away.
- A list prefetches the covers of each page it loads (`CoverImages.prefetch`).
- Cleared with the snapshots at sign-out.

A cover loaded by URL is the one network read a pure component may do: it draws its
placeholder in a preview, and that is enough.

## Pagination

Long lists — the library, the sagas, the authors, a friend's shelf and sagas — load by pages.

- **Cursor, not offset.** Read `hasMore`, pass the cursor of the last row as `after` — its id,
  or the page's `endCursor` where a row has no single id (a saga row is a saga and an
  edition). A cursor naming a row no longer there restarts from the top. An offset shifts
  under a list that changed between two pages and drops or repeats rows; every list pages by
  cursor, and `CursorPage` carries a page and its cursor to the ViewModel.
- **Page size is sized to the screen, not to the dataset.** Sixty rows fill several screens of
  the list on the smallest phone; the mosaic shows some seventy covers a screen, so its page is
  140. The server caps a page (200 for the library).
- **Prefetch before the end.** The row `prefetchThreshold` from the end starts the next page
  (`onPrefetch(id)` → `prefetchIfNeeded(for:)`): 8 rows in a list, 42 covers in the mosaic.
  Well below the page size, or the next page loads as soon as the first is shown.
- **`LoadMoreRow`** closes the list while `hasMore`: a spinner that loads on appear, and a
  "Réessayer" button once a page failed, otherwise the spinner would turn forever.
- **A generation token** guards every load: a page asked for before a reload is dropped
  rather than appended to the list that replaced it. A new view or filter cancels the reload in
  flight, shows that view's snapshot, and loads its first page.
- **Reload keeping depth.** After an edit on page three, `load(keepingDepth: true)` fetches as
  many rows as are shown, in as many capped pages as needed, swapped in at once so the list
  never shrinks in between and the reader stays where they were.
- **Patch rather than reload** when the write named one row (see below): `apply(book)` puts the
  row back where the server would now shelve it, or drops it when it no longer belongs to the
  view; a row shelved past the last loaded one waits for its page.

## Change notices

Every mutation goes through `GraphQLHelpers.perform`, which posts `.boukinDataDidChange` once
the write landed — so no screen has to remember to.

- One notice for everything: lists are cheap to refetch, and naming what changed for each
  screen to decide whether it cares is where stale rows come from.
- A write to one book or one saga carries a `DataChange` (`.book(id:)`, `.series(id:)`) as the
  object, so a list can patch that row instead of reloading.
- A mutation that cannot change the library passes `changesLibrary: false`.
- **Only screens listen.** A page or organism never subscribes; the screen reloads its
  ViewModel and the page redraws.
- `loadOnAppear()` asks nothing once the server has answered: coming back to a tab redraws
  nothing new, the notices already did.

## Previews and fixtures

**Every view has a `#Preview`**: atoms, molecules, organisms, pages. Preview names are
English; the copy inside is French like the app's.

- Fixtures sit beside their type as `static let preview` (`Dashboard.preview`,
  `AwaitedEdition.preview`, `SagaDiscovery.preview`), or in `{Domain}Fixtures.swift` when there
  are several. Tests reuse them.
- A page gets one preview per state that matters: filled, empty, loading, failed, first use.
- A screen's preview is a smoke preview at best: it is where nothing is designed.
- **A view that resists previewing is a design smell**: pull the pure part out (as
  `FriendBookPage` was out of `FriendBookView`) rather than skip the preview. The one accepted
  exception is a view built on a StoreKit `Product`, which has no public initializer.
- Fixtures serve previews, unit tests, the App Store's and the site's images, and the few states
  the local server cannot give. A screen is checked and captured on the
  [local server](#captures-the-simulator-on-the-local-server), never on a fixture written for it.

## Captures: the simulator on the local server

A screen is checked and captured in the real app, on the simulator, signed in on the
[local server](local-server.md): a real library, the real queries, the real navigation. It shows
what a fixture hides: a field the server does not send, a long title, an empty rail, a slow answer.

```bash
scripts/local-app.sh                          # the server, the build, the install, the app open on the real library
scripts/local-app.sh --account a              # the onboarding; b: a small library; d: no subscription
scripts/local-app.sh --appearance dark --language en --no-build
scripts/local-app.sh --shot build/captures/book.png
```

- **The page is reached as a reader reaches it**, by taps, with the session's simulator tool. In a
  session that has T3's device tools, `--no-launch` prints the launch arguments, one a line: each
  goes in a `--launch-args` of the tool's `open … --relaunch`, which then taps and captures.
- **A state is made, not faked**: a book is added, a friend invited, a scan sent. The space is thrown
  away at the end, and `curl -X POST …/mode/slow` (or `down`, `refused`) gives the waits and the failures.
- One simulator at a time on the Mac: the one already up is used, else the shared iPhone 17.
- **A state the local server cannot give** comes from the fixtures, on the iPhone, below: a connection
  to Audible, Kindle or Goodreads, blocked notifications, a release on a given day, the Premium of the
  App Store, first-time bubbles. A page the local server shows gets no entry in `ShowcaseScreen.swift`.

### The iPhone, for the fixtures

`scripts/device-capture.sh` draws those states on the reader's iPhone ("TiPhone junior", plugged in by
USB), with no simulator and on the real device.

Both `device-capture.sh` and `install-device.sh` first run `scripts/require-current-main.sh`,
which refuses a checkout that lacks a commit of `origin/main`: the phone keeps the last build
installed, and one cut from an older main takes back what main has shipped. Rebase, then
capture.

```bash
scripts/device-capture.sh home build/captures/home.png
scripts/device-capture.sh library dark build/captures/library-dark.png
scripts/device-capture.sh home light out.png -- -showcase-prompts audible,kindle
SKIP_BUILD=1 scripts/device-capture.sh news out.png   # the build already on the phone
```

Several screens in one run: `scripts/device-capture.sh --batch build/captures home library:dark
news@bottom statistics:dark`. The app launches once. Each later screen comes from a showcase link,
`shiori://showcase?screen=<name>&appearance=light|dark&anchor=center|bottom|<0-1>`
(`ShowcaseSwitch`, Debug-only), which replaces the per-screen launch arguments and redraws the
signed-in root from the start. A capture is kept once two in a row agree. Files are named
`<dir>/<screen>[-<appearance>][-<anchor>].png`, and the arguments after `--` apply to the whole
run. `premium-member` and `premium-member-store` keep a launch of their own, since their
Premium state is read at launch.

The script builds with `scripts/ios-build.sh device` (Debug, `generic/platform=iOS`, in Xcode's
own DerivedData from the main checkout, at `<slot>/build/dd` with the main checkout's
`SourcePackages` from a build slot; see [Build](#build)), installs only when the binary changed, copies
`docs/screenshots/covers/` once into the app's caches (the iPhone cannot read the Mac's disk as a
simulator does), opens the screen with `-showcase -showcase-tab <screen>
[-showcase-appearance light|dark]`, captures with `devicectl device capture screenshot`, and
closes the app. One session at a time: the lock is `build/ios-device.lock` in the main
checkout, with an `owner` file; a session waits for it, and a dead owner's lock is taken over.
The build itself also takes the Mac's single heavy-build slot, `~/.cache/build-slot-1.lock`
(shared with every `xcodebuild` of every project on the Mac), and releases it the moment it
ends.

A capture with no rebuild (`SKIP_BUILD=1`) takes a few seconds; no simulator stays up between
captures, so nothing is spent while idle.

**The iPhone is signed in to the reader's real account.** A capture must leave it as it found
it, which the showcase guarantees in Debug builds (`ShowcaseDevice.swift`):

- `ShowcaseNetworkGuard`, first in the HTTP chain, refuses every GraphQL request: no read or
  write reaches the server with the reader's token, and no 401 can sign them out.
- The app's defaults are saved before the first showcase screen and put back on the next
  ordinary launch; the share extension's waiting item and the last Audible title are left
  alone.
- Never uninstall the app (it holds the sign-in and the Audible downloads), never write
  through a screen outside the showcase, never change a phone setting.

What the iPhone cannot do, and the way round:

- **Free taps.** `devicectl` has no tap. A tab opens from `-showcase-tab`; a page drawn from
  its fixtures alone opens from `-showcase-screen <name>` (`ShowcaseScreen.swift`, the names of
  Android's `preview` extras, e.g. `scripts/device-capture.sh goodreads-books dark out.png`;
  `-- -showcase-anchor center|bottom` opens a long page scrolled, so three captures stitch into
  a full-length board artboard);
  any other screen deeper than a tab is captured on the local server, or, when it must be the
  iPhone, through a UI test: `BoukinUITests/DeviceScreenTest` (or a test of its own
  that taps its way there) with
  `TEST_RUNNER_BOUKIN_SCREEN=news TEST_RUNNER_BOUKIN_APPEARANCE=dark xcodebuild test
  -destination 'id=00008130-000A2068029A001C' -only-testing:BoukinUITests/DeviceScreenTest
  -resultBundlePath <path>`, then `xcrun xcresulttool export attachments --path <xcresult>
  --output-path <dir>`. Remove the `BoukinUITests-Runner` app it installs afterwards
  (`devicectl device uninstall app … com.shiori.app.uitests.xctrunner`): never the app itself.
- **Light and dark.** The phone's setting is the reader's: `-showcase-appearance` forces one
  in the app alone.
- **Several sessions at once.** One iPhone, one lock: sessions take turns. A session that
  cannot wait draws the same screen on the simulator (`-showcase`, same arguments).
- **A locked phone.** Installing works locked, launching does not: the script stops and says
  to unlock it. Auto-Lock set to Never keeps it ready while plugged in.
- **Unit tests** run on the iPhone too, with no simulator, once per batch at the push
  (`scripts/pre-push.sh`): no ticket runs them. `scripts/ios-test.sh` runs every unit test,
  `scripts/ios-test.sh HomeViewModelTests` one suite, `--rerun` again without compiling. It
  compiles once for `generic/platform=iOS` (`build-for-testing`, under the build slot), then
  runs on the phone without building (`test-without-building`, under `build/ios-device.lock`),
  and prints the count and the failures. The host app stays an empty screen while XCTest
  drives it (`BoukinApp.hostsUnitTests`), so it neither reads the account nor registers the
  phone; the tests write only to throwaway defaults suites. With no iPhone the same command
  runs on the simulator.
- **The status bar** shows the phone's real time and battery, not Apple's 9:41: the App Store
  captures stay on the simulator (`scripts/screenshots.sh`).

## The App Store panels

The store asks for one set a device family, and refuses an app that runs on the iPad without the
13" one: `docs/screenshots/appstore/<lang>/` (iPhone, 1320x2868) and
`docs/screenshots/appstore/ipad/<lang>/` (iPad, 2064x2752). Both are committed; the release
uploads both (`scripts/upload-appstore-panels.ts`), after checking that no folder is empty and that
every panel has its size.

- **iPhone**: `bun scripts/appstore-panels.ts [--language en]` captures the phone and lays the panels out.
- **iPad**: `scripts/ios-build.sh sim`, then `ios-queue run -- bun scripts/ipad-captures.ts` takes the
  screens in both languages on the « iPad Pro 13-inch » simulator, no other one being up, and the wide home
  of the landing page (`site/screens/<lang>-ipad.jpg`). `bun scripts/appstore-panels.ts --ipad [--language en]`
  lays the panels out.

## Tests

Previews check how a view looks; unit tests check what the app decides. They do not overlap.

- **What is tested**: ViewModels with a fake client — the state after a load, after a failure
  over rows and over nothing, a stale page dropped by the generation token, `apply(book)`
  placing or dropping a row, `keepingDepth` fetching enough pages; and the pure functions on
  models (ordering, sectioning, formatting).
- **What is not**: a SwiftUI `body`. A test that inspects a view hierarchy breaks on every
  layout tweak and proves nothing a preview does not show better.
- A test needs no network, no Firebase, no simulator state: the client is built inline, the
  data comes from the fixtures. A cached ViewModel takes `caching: false` (Discover's
  `snapshots: .none`), so a test neither reads nor leaves a snapshot on disk.
- The doubles every test shares — `Boom`, `Flag`, `Calls` — are in `BoukinTests/Support/`.
- The suite runs once per batch, at the push (`scripts/pre-push.sh`), on every pull request
  that touches the app, and at release, where a failure blocks the upload and the submission.
- `BoukinUITests` keeps the end-to-end screenshots; it is not where logic is tested.

## Design conventions

- **Who wrote it, who reads it**: every page of a book, held or not, and every page of the
  home's hero names them with `BookAuthorLine` and `BookNarratorLine`: a chevron, one person
  opens their page, several open a menu. A recording always names its narrators. The screen of a
  book the reader does not hold adds `.bookPersonDestinations($openPerson)`, and an author's page
  opened from it takes `isOffered: true`, or it answers nothing for an author not held.
- **Book pages look alike.** A screen showing a book (announced, awaited, suggested, a
  friend's) composes the shared book parts: the read-only header, `LabeledInfoRow` for facts,
  the orange "Sort en…" banner. Only known fields are drawn. Never a bespoke layout.
- **Colours that mean something**: an upcoming or announced date is orange, an available one
  green. A destructive button's icon is red too — with `.labelStyle(.row)` it stays accent
  blue unless coloured.
- **Gold means Premium, and only Premium.** Pills and labels stay white on glass, with one
  exception: the reader's Premium status is drawn in gold
  (`PremiumGold`), as the ring of `PremiumAvatar` and the `PremiumBadge` beside their name on
  the settings' profile row. Gold is never used for anything else.
- **A rail holding one card draws it full width**: the screen's width less its 20 pt margins,
  with no page dots. From two cards on, each is 10 pt narrower so the next one peeks in.
- **Large cards keep one fixed height.** Every large card of a page — the shelves', the
  agenda's, the prizes' — stands at `NewsLargeCard.height` (159 pt), and every card of a
  release rail at `SeriesReleaseCard`'s 150 pt, whatever their title or tags say: a fixed
  `frame(height:)`, never `minHeight` plus `fixedSize`. A long title closes on an ellipsis.
- **A card never grows past its frame.** What sits in a row of fixed width (a card's buttons)
  falls back to a narrower form when it does not fit (`ViewThatFits`): the wish capsule loses
  its words before the card overflows onto its neighbour.
- **Every Actualité card shows its day** in a date box, past days included, since the page is
  news: the day a release came or comes out, the day of a friend's move. The prizes have
  none, and neither does what is announced with no date at all.
- **A series card keeps its date box** in the top corner, past days included; how long is left
  before a volume ahead is an outlined tag just above the series' name, on the leading side,
  and only for a day to come.
- **Sections stay simple** (base rules, for now): a section's header is its title alone, with
  no subtitle under it; a rail of covers shows the covers alone, with no title or author under
  them (what a cover must say, a date for instance, sits in its foot); and a section with
  nothing to show is not drawn at all — no empty card in its place. One exception: a section
  that stays empty until the reader does something keeps its title over a card where they do it,
  in place (Découvrir's favourite authors and narrators while none has a heart: portraits to
  heart, `MissingFavoriteShelf`). The server says when and whom, never the emptiness alone, and
  the card stays until the next visit once used.
- **A cover always opens its own book**, held or not, in a saga's row and on its screen, a
  friend's included; only the row's title opens the saga. A volume a friend lacks opens the
  reader's own copy when they hold it, else the page of a book not in the library.
- **Icons beside a title and description sit at the top** (`HStack(alignment: .top)`), never
  centred.
- **No hint text under sections** — no `footer:` caption explaining a picker. A message that
  matters in one state is a row inside the section, shown only in that state.
- **A page's last element scrolls fully clear** of the tab bar and of the player's capsule,
  with 32 pt of air after it; what floats at a page's foot (the AI pill, the note composer)
  sits above both. iOS gets the room from the bottom safe area; Android from
  `pageEndRoom()` / `bottomCovered()` (`TabBar.kt`), never a fixed number.
- **Toolbar actions are icon-only**, through `ToolbarIconButton` and `AsyncToolbarButton`;
  the title is kept for VoiceOver. Cancel `xmark` on the left, confirm `checkmark` on the right.
  A text-only item never moves into the iPhone Duo's vertical bar. Close or cancel is
  `.cancellationAction`, confirm is `.confirmingAction` (pinned trailing from iOS 27, so it
  heads the Duo's vertical bar and never overflows).
- **A bar that scrolls away takes no touch while it shows nothing.** A clear navigation bar still
  takes every tap on its width, and sends the page to its top. The home and the tabs' own pages
  let them through (`scrollBarGround(leavesWhole:)`, `NavigationBarTouches`), because every item
  of their bar leaves with it. A bar that keeps a button (Back, a filter, the sidebar's) keeps
  its touches: `leavesWhole` stays off there.
- **One rule for the ground of a bar over a scrolling page** (`scrollBarGround`): clear at the top
  and while the reader scrolls down, a soft blur in dark once they scroll back up, a hard edge in
  light as soon as the page is off its top. A page named in its bar takes `scrollAwayBar`: the name
  leaves, Back and the page's buttons stay, and only on a tab's own page does everything leave. A
  page named by its hero takes `heroBarEdge`. Never `scrollEdgeEffectHidden` nor a hidden
  `toolbarBackground` by hand. On an iPad's whole screen the tabs float over the page on their own
  glass, and no page draws a ground behind them, in light or in dark. Sheets, forms, settings and imports keep the system's bar.
- **A film in the home's carousel** (`CaptureShareDemo`) keeps its step in an `@Observable`
  (`CaptureDemoPlayback`) read only by the views that move: held by the carousel, each step would
  rebuild every page. It plays three times a launch, only while its page is the one shown, and is
  one picture with Reduce Motion.
- **A feature nobody would find gets a first-time bubble** (`DiscoveryTip`): a flat blur without a
  rim or a shadow, never glass, an arrow on the very button that does it, one line, « Compris ».
  `DiscoveryTips` spaces them out, or none is read: none on the first day, then one a day in the
  whole app. Left without its « Compris », one lets the others pass and comes back a week later,
  three times in all. Only the lock of an import does not wait its turn (`waitsItsTurn`): it is of
  no use later. Never for a feature the reader uses: the page says so with
  `.discoveryTipUsed(.tip, when:)` (an author followed, an edition awaited), and using it is worth
  « Compris ». The button says it is there with `.discoveryTipTarget([.tip])`,
  empty when what the bubble says would not be true of it; the Screen shows it with
  `.discoveryTips([.tip])`, outside its `.toolbar`. A plain button of the bar is found by its
  titles (`barButton:`), never by its accessibility identifier, which exists only while
  something drives the app: a bubble in the bar is checked on the iPhone, not only on a driven
  simulator. A line under the fold gives its target only while it is on screen, once seen whole (`FactLinkCell`),
  or its bubble would spend its day out of sight. A bubble whose feature ends in a
  notification adds « Activer les alertes » while iOS was never asked. Off in the showcase, but
  for its `tip-…` screens, and in the end-to-end runs.
- **Every round or capsule action button uses `ActionButtonStyle`** (`.actionPrimary` white,
  `.actionGlass` glass, `.actionRound()`, `.actionWide` across a sheet, `.heroProminent`), never
  `.glassProminent`, `.glass`, `.borderedProminent` or a hand-made `glassEffect` capsule: one
  press for the whole app (sunk to 0.92, 0.96 across the screen, a bounce back; dimmed only
  under "Reduce Motion"). `.actionShape(.circle)` turns a group round. Top bars, the tab bar
  and menu rows keep the system's. Monochrome: white, glass and black, never a colour for
  "done" or "refused".
- **A button says what its tap did.** A call it waits on goes through `AsyncButton`: the
  working state below; with `outcome:`, a success tap once done, a shake and an error tap
  once refused. A two-state button is an `ActionToggle`: its symbol is the action and never changes —
  a bell to follow, a slashed eye for « Pas intéressé » — only its fill says the state: glass
  off, white on. Never a slashed variant for the off state. It turns over at once, and shakes
  back if the server refuses. VoiceOver says the action.
  Every eye takes away what it belongs to, so "+ Ajouter" leaves and it widens into « Masqué »
  (`ActionToggle.Hiding`): the white fills it from the leading edge in 5 s, a second tap takes it
  back, and then the hero's page or the large card leaves its line, a book's own page closes. It
  fills only while in sight, no sheet over it, never under VoiceOver or Switch Control.
  **Going on to something else settles the choice at once**, without waiting for the white: a tap
  anywhere but on the button (`TouchesElsewhere`, which hears the whole window), the next card
  swiped to, another tab, the app left. What leaves waits for the swipe to come to rest, and the
  card swiped to stays put (`keepsCardShown(of:)` on a row of cards). The page scrolled up or down settles nothing: the card would close up
  over what is being read. A book's own page is settled the same but stays open
  (`Hiding.leavesOnNextAction`). Refused by the server, even after it left, the book comes back. A new eye passes `hiding`.
  **Only the eye fills.** A choice made of "+ Ajouter" is said by its capsule (« À lire »,
  « Envie », « Vu »), on the hero and on a large card as on a book's page, with no countdown:
  the eye leaves, the capsule takes its room, and the book stays until the reader leaves the
  screen (`releaseTaken`, `leaveTaken(but:)`). A tap on the capsule asks before taking the choice
  back. The row stays on screen through the reload its own write sets off (`keeping(_:asIn:)`).
- **"+ Ajouter" asks what « Déjà lu » means** (`AddMenuSections(onKnown:)`, `.asksHowKnown()` on
  the button): into the library, or known only, and « Déjà vu » asks whether the story was liked.
  Known only, nothing enters the library: the client's `tellKnown` records a `KnownStory`, no
  list offers it again, and `forgetKnown` takes it back with the key it answered. A new place
  that offers a book the reader does not hold passes `onKnown`, or `onKnow` on `UnownedBookPage`;
  the scan alone does not, since its book is in the reader's hands.
- **Every menu that adds a book offers « Ne pas partager »**, at its head
  (`AddMenuSections`, which draws `AddHiddenToggle` wherever the book may be taken). Ticked, the
  menu stays open, the wishes go idle (friends see the wish list) and the status touched next
  adds the book hidden by its first write, never by a second one. The tick lives outside the
  menu, in the view that opens it, and travels with the choice down to the mutation: a new way
  of adding a book takes a `hidden` value and sends it.
- **A button that needs no answer acts at once**. Adding to a list,
  watching (« Guetter »), marking read, a favourite, a recommendation taken: the done state is
  drawn on the tap (after the menu folds, ≈450 ms), the request leaves behind it, and a refusal
  puts the old state back with a shake. No ring, never a wait. A bar button of that kind is an
  `AsyncToolbarButton(showsRing: false)`.
- **The ring is only for a button whose next step waits on the server**: it verifies something
  (a save in a sheet, a sign-in, a connection, a payment) or opens a page with what comes back
  (a scan, an import). There, one working state for every button (board « Bouton en cours »),
  as the App Store's « Obtenir »: `.actionWorking(isWorking)` on the button and its label in
  `WorkingLabel`. Never greyed and never `.disabled` while it works: taps are ignored, the look
  stays. Nothing shows for a call shorter than 300 ms; once shown, the ring stays 0.5 s at
  least. Then a capsule in the action style contracts into a circle of its own height holding
  `WorkingRing` (a thin ring turning, the label's colour), **anchored on its leading edge**: the
  neighbours on its right (the eye, the store) follow it in the same spring, and come back with
  it as it grows into its done state (« Envie », « À lire », « Lu »). A button alone on its line
  (`actionWide`, a centred one) contracts towards its centre. A round button, a bar button or a
  list row keeps its size and only swaps its icon (or trailing accessory, `WorkingAccessory`)
  for the ring. Never the system `ProgressView` in a button; page loaders keep theirs.
- **Every change of state is animated, Apple-like.** Nothing jumps: a control that turns into
  another (the sleep timer into its countdown pill), a row or pill that appears or leaves, a
  figure that changes. Use a spring (`.smooth`, `.snappy`), `matchedGeometryEffect` for a shape
  that becomes another, `contentTransition(.numericText())` for figures, `.transition` for
  what comes and goes; both directions, short (≈0.3 s), plainer under "Reduce Motion". Any new
  UI ships with its animations, unasked; Android follows with the same motion.
- **A tappable row answers on its whole width**: a `.plain` `Button` whose label carries
  `.contentShape(.rect)`, set in the row view so every caller inherits it. Never
  `onTapGesture` in place of a button.

- **A service has one logo, everywhere.** Audible and Kindle are drawn with the template SVGs
  of the asset catalogue, `audible-logo` and `kindle-logo` (`ImportSource.logo`), tinted like
  text: settings rows, the empty shelf's cards, onboarding, the connection and import screens,
  the store links, the home's prompts. Never an SF Symbol (`headphones`, `book.closed`), a
  PNG app icon or a hand-drawn mark in their place, and never a new copy: the sources are
  Simple Icons' `audible` (https://simpleicons.org/?q=audible) and Iconify's `arcticons:kindle`
  (https://icon-sets.iconify.design/arcticons/kindle/). The board uses the same files, under
  `project/logos/`. Amazon keeps `amazon-logo`. The line of what readers make of a book
  (`CommunityRatingLine`) opens on its source's logo; Goodreads' « g » stands there in a rounded
  square, `goodreads-badge`, since alone it reads as a letter.

- **No icon on a cover.** A recording is said by its outlined « AUDIO » tag (`OutlinedTag`,
  `CoverTags`), never by headphones: in the cover's top right corner (`BookCover.showsAudioTag`,
  `PosterCover`), or, in a hero whose details stand beside the cover, among those details
  (`showsAudioTag: false` on the cover). Where something else holds the top of a poster (a friend's
  pill, a release's calendar leaf), « AUDIO » gives way: it is not drawn at all, neither under it nor
  in the foot, whose line stays. A foreign edition's language keeps its tag under the pill, except
  on the rails of the Amis tab, where it gives way too. No status disc (tick, plus,
  clock) is pinned to a cover either. What stays on one is the reader's rating, stars or heart, and
  what an outlined tag holds, as « downloaded ». A tag or a poster's line keeps its standard size
  whatever the reader's text size (`sizedForCover`), and a cover without a photo starts its title
  under the tag. Android draws the same.

- **Light mode is designed, not inherited** (most readers use it).
  A page's hero follows the scheme: `CoverBackdrop` is a pale wash of the cover in light (the
  page's ground under the blurred cover, then 62 % of `systemBackground` over it, 35 % on an iPad:
  `coverWash`, which `HeroInk` follows by raising its floor to 85 %) and a darkened
  ground in dark; its text uses `Color.primary`, never `.white`. A card's backdrop
  (`ground: .clear`) sits over the page like a cover and stays dark in both schemes, with
  white text. Restated for light:
  - **Labels on or under a cover** stay white: they sit on the cover or its blur.
  - **Pills** stay white on glass over a cover; on the page's ground they take `Color.primary`.
  - **The solid action button** (`ActionButtonStyle` `.white`) is the page's ink inverted:
    white with black text in dark, black with white text in light. Glass carries `Color.primary`.
  - **Blur, never darken** still holds: in light the blur is washed out, never darkened.
  - **The white dot** for news takes `Color.primary` on the page's ground.
  - **A hero's lesser lines** (author, date, origin, chevrons) over the wash take
    `.heroSecondary` or `.heroInk(x)` (`HeroInk`), never `.secondary` or a bare
    `Color.primary.opacity(x)` under 0.7: in light they hold 70 % of the page's ink, 4.5:1
    over any cover; in dark they keep their own ink.
  Never force `.environment(\.colorScheme, .dark)` on a section that lies on the page; only on
  what lies on a cover. A forcing the app ships says why just above it,
  `// Dark in both schemes: <why>` (on a cover, the camera on black, an immersive wall, a
  floating HUD), and `bun scripts/check-ios-dark.ts` fails on one that does not; it runs in
  `ios:release-check` and in CI. Sheets, imports and the scan's pages follow the scheme like
  any page; only the camera and the photo analysis stay on black.
  **Every new or changed screen is captured in both schemes** (`-showcase-appearance light`
  and `dark`) before it is shown for validation, and gets a showcase screen if it has none.

- **The reader's appearance is set on the window**, once, by `AuthRoot` (`AppAppearance`,
  « Apparence » in the settings, `.windowAppearance`): the phone's own by default, else light or
  dark, sheets included. Never `preferredColorScheme` in a shipped view: an open sheet keeps its
  old scheme when it goes back to the phone's. The widgets follow the phone.
  `-- -app-appearance dark` opens the app on a choice.
- **A grid of covers takes its columns from the reader's choice**: `gridItems` of
  `@Environment(\.coverGridSize)` (`CoverGridSize`, « Taille des grilles » in the settings, set once
  by `AuthRoot`), never a count of its own; its covers' feet grow with it. The rails, the series'
  cards and the genres' tiles keep their size. `-- -cover-grid-size large` captures a screen at
  another size.
- **A mosaic's cover carries no live effect and no loader of its own**: its foot is `CoverFoot`,
  whose blur is computed once (`CoverEffect.foot`) and read straight from memory, its stars one
  image per rating. A grid that changes size zooms between grids already drawn, as the preview of
  « Taille des grilles » does; it never resizes its covers on each frame.

## Localisation

Strings are written in French in Swift and are the catalogue keys (`sourceLanguage: fr`); the
development language is English, the fallback for every other iPhone language. Every key needs
an explicit `fr` unit, or a French iPhone falls back to English. After any on-screen text
change: build, then `bun scripts/check-strings.ts <derived-data> --write`, fill the translations
it lists, and commit the catalogue with the UI. CI runs the same check without `--write`.

The app speaks French, English, German (`de`), Spanish (`es`), Italian (`it`) and Brazilian
Portuguese (`pt-BR`, `pt` on the server):

- **The reader is addressed informally**: « du », « tú », « tu », « você ». French keeps « vous ».
- **A count agrees through plural variations**, never « (s) ».
- **A text built around a date or a month reads with what it receives**: « octobre 2027 » and
  « 2027 » go through the same key. Where a language has no preposition for both (German,
  Italian), the translation leaves it out or uses a colon (« Uscita: %@ »).
- **What names the app's language says the language** (« Bientôt en FR » is « Bald auf Deutsch »).
- German runs about a third longer than French: a changed label is looked at in German too
  (`scripts/local-app.sh --language de --no-build`).
- The showcase, its covers and the store panels exist in French and English only; every other
  language is shown the English ones.

## GraphQL

- `{Domain}API` enums wrap the generated operations and return app models.
- After a schema change: `bun run generate:graphql`. The build scripts regenerate the Apollo
  code themselves when the schema or an operation changed (`ios_generate_graphql` in
  `scripts/ios-lib.sh`, with the CLI that matches the Apollo package, 2.2.0, at
  `~/.cache/apollo-cli/apollo-ios-cli`; `build/apollo-cli/` holds 2.5.0, which Apollo 2.2.0
  refuses). By hand: `cd ios && ~/.cache/apollo-cli/apollo-ios-cli generate`.
- The schema is not versioned: a field the app stops using is deprecated, never removed in the
  same change ([api-evolution.md](api-evolution.md)).

## Build

Never a hand-written `xcodebuild` line. Three scripts, one set of settings
(`scripts/ios-lib.sh`):

```bash
scripts/ios-build.sh                 # Debug for the iPhone (what device-capture.sh installs)
scripts/ios-build.sh sim             # Debug for the shared simulator
scripts/ios-build.sh release         # Release, unsigned: bun run ios:release-check
scripts/ios-test.sh [Suite…]         # the unit tests, on the iPhone, else on the simulator
scripts/ios-test.sh --rerun Suite    # again, without compiling
scripts/pre-push.sh                  # every push-time check, the suite and Release included
```

Each one copies the gitignored files a slot lacks from the main checkout
(`GoogleService-Info.plist`, `Secrets.swift`, `Package.resolved`), regenerates the Apollo code
when the schema or an operation changed and only then, waits for the Mac's build slot, prints
the errors alone on failure and writes the full log under `build/`. Why one place:

- **A changed build setting recompiles everything.** `xcodebuild` reruns every task whose
  command line changed: a line with one more setting than the last one rebuilt the whole app.
  The settings live in `ios-lib.sh` and nowhere else.
- **The compilation cache is shared by every checkout**
  (`COMPILATION_CACHE_ENABLE_CACHING=YES`, the store beside Xcode's DerivedData, prefix
  mappings that take the checkout's path out of the keys). A slot that reaches a tree another
  checkout already compiled replays it. It needs explicit modules: never pass
  `SWIFT_ENABLE_EXPLICIT_MODULES=NO`.
- **One build at a time on the Mac, every project included.** The slot is
  `~/.cache/build-slot-1.lock`; each wait is written to `~/.cache/build-slot.log`.
- **The Apollo code keeps its time.** `apollo-ios-cli` rewrites every file it generates;
  the scripts regenerate only when an input changed and stamp the files by content
  (`scripts/stable-mtimes.py --by-content`).

### What makes a build long

- **The Mac, not the code.** The same build takes four times longer beside another one.
  Whatever compiles or tests heavily takes the slot; nothing heavy runs outside it.
- **A slot kept warm costs one to four minutes a ticket**, a fresh worktree a whole build:
  never create one.
- **A targeted test run saves nothing.** Compiling is the cost, and the run has a floor of
  install and launch: one suite takes as long as the whole suite. No ticket runs them.
- **One destination per ticket: the iPhone.** The simulator is the fallback, and costs a second
  build.
- **Disk.** A slot's `build/dd` holds 1.4 GB per destination and configuration (3.5 GB with
  simulator, iPhone and Release); the shared cache is purged with Xcode's DerivedData by the
  weekly cleaning.
- **The app target is not split into one package per feature.** Packages would shorten a
  one-feature build, for weeks of work on access control across every shared type. Not worth it
  while the Mac's load is the larger cost.

## Known divergences

What is left out of line:

- **App-level services** still read their APIs directly — `OnboardingGate`,
  `SubscriptionStore`, `PushRegistrar`, the Audible and Kindle background syncs. They are not
  views; a client for them waits until they need tests.

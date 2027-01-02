import SwiftUI

/// What the reader takes of a friend's recommendation from the hero's
/// "+ Ajouter": onto the pile or among the books read, in a format; onto the
/// wish list; its edition in the app's language awaited.
enum RecommendationTake: Equatable, Sendable {
    /// `hidden`: « Ne pas partager » was ticked in the menu.
    case add(CopiedStatus, BookFormat, hidden: Bool)
    /// Onto the wish list, in the format chosen.
    case wish(ReleaseFormat)
    case awaitEdition(ReleaseFormat)
    /// The story known already, with no book of it kept.
    case known(KnownAs)

    /// What the button says once it went through.
    var taken: TakenState {
        switch self {
        case let .add(status, format, _):
            status == .read ? .read(isAudio: format == .audiobook) : .toRead(isAudio: format == .audiobook)
        case .wish: .wished
        case let .awaitEdition(format): .awaited(format)
        case let .known(known): .known(known.how)
        }
    }
}

/// What the home screen's carousel puts forward, a page each: what came out
/// lately, then what comes out within the week, then the month's discoveries —
/// or, once the reader took or turned down every one, the page that says the
/// month is done; or, while the shelf holds too few books, the page that shows
/// what is coming and how many are missing; or, when nothing on the shelf is
/// rated, the page that asks for a rating, without which no selection is made;
/// or, while the month's selection is being made, the page that says so, where
/// it will stand. Last, one thing the reader has not set up yet: Audible,
/// Kindle or a first friend. What a shared capture brings has a page beside
/// them, which leads while it is new.
enum HomeHeroItem: Identifiable {
    /// A book a friend finished and recommended to the reader: it leads.
    case recommendation(ReceivedRecommendation)
    case release(HomeRelease)
    case discovery(Suggestion)
    /// A book the store charts of the reader's genres make popular, after
    /// the month's discoveries.
    case popular(AcclaimedBook)
    /// Nothing on the shelf rated, so no selection made for the month,
    /// `YYYY-MM`.
    case needsRatings(String)
    /// Too few books on the shelf for a selection yet: what it will bring,
    /// and how many are missing.
    case fewBooks(SelectionGoal)
    /// The selection of the month, `YYYY-MM`, is being made: it holds the
    /// discoveries' place until they come.
    case arriving(String)
    /// Something to set up, after every other page.
    case prompt(HomePrompt)

    var id: String {
        switch self {
        case let .recommendation(recommendation): "recommendation-\(recommendation.id)"
        case let .release(release): "release-\(release.id)"
        case let .discovery(suggestion): "discovery-\(suggestion.id)"
        case let .popular(book): "popular-\(book.id)"
        case let .needsRatings(month): "needs-ratings-\(month)"
        // Not by its count, which rolls in place as books are added.
        case let .fewBooks(goal): "few-books-\(goal.month)"
        case let .arriving(month): Self.arrivingPrefix + month
        case let .prompt(prompt): "prompt-\(prompt.rawValue)"
        }
    }

    /// What the id of the wait on the selection starts with: once it has left
    /// the line, its id alone tells it was there.
    static let arrivingPrefix = "arriving-"

    var isDiscovery: Bool {
        if case .discovery = self { true } else { false }
    }

    /// Whether the page has a row of buttons: the wait on the selection asks
    /// nothing of the reader.
    var hasButtons: Bool {
        if case .arriving = self { false } else { true }
    }

    /// Whether the page slides out as it leaves, the next one coming into its
    /// place: the page shown alone. One that leaves or comes in beside it —
    /// a popular book taken, the server lists another after it — would slide
    /// over the page the reader stays on. Nor the wait on the selection, which
    /// melts into the discoveries where they stand: no page turns.
    func slidesOut(shown: ID?) -> Bool {
        if case .arriving = self { false } else { id == shown }
    }

    fileprivate func transition(shown: ID?) -> AnyTransition {
        .asymmetric(
            insertion: .opacity,
            removal: slidesOut(shown: shown) ? .move(edge: .leading).combined(with: .opacity) : .opacity
        )
    }

    /// How far ahead a release leads the carousel: six days, so the day it
    /// names is never today's weekday, a week on.
    static let releaseWindow = 6
    /// How far back a release out stays in the carousel past the month it
    /// came out in: the week, so the turn of a month never drops yesterday's.
    static let recentWindow = 6
    /// How many popular books follow the discoveries: the rail of Découvrir
    /// holds the rest.
    static let popularLimit = 3

    /// What came out first, the newest first: a day this week or this month,
    /// then what is announced for this month without a day. Then what comes
    /// out within the week, the soonest first, then the discoveries. A
    /// release the reader marked seen is left out. A month with no selection
    /// for want of a rated book closes on its page, one for want of books says
    /// so before the popular ones, as one whose selection is being made says it
    /// is on its way; one whose discoveries ran
    /// out has none: the hero goes. A release out that the alert tapped told
    /// stays in the line however long ago it came out: an alert may be two
    /// weeks behind the day.
    static func items(
        recommendations: [ReceivedRecommendation] = [],
        releases: [HomeRelease],
        discoveries: [Suggestion],
        popular: [AcclaimedBook] = [],
        needsRatingsMonth: String? = nil,
        selectionGoal: SelectionGoal? = nil,
        arrivingMonth: String? = nil,
        seen: Set<HomeRelease.ID> = [],
        told: HeroFocus? = nil,
        prompt: HomePrompt? = nil,
        captureInvite: CaptureInvitePlace? = nil,
        today: Date = .now
    ) -> [HomeHeroItem] {
        let month = localMonth(today)
        var out: [(HomeRelease, Int)] = []
        var thisMonth: [HomeRelease] = []
        var coming: [(HomeRelease, Int)] = []
        for release in releases where !seen.contains(release.id) {
            // A favourite author's work to come stays in "Prochaines
            // sorties": the hero tells it once out, as the morning alert does,
            // whose tap opens here.
            if case .announced = release {
                guard let date = release.date, date.count == 10,
                      let days = daysFromToday(date, today: today), days <= 0 else { continue }
            }
            guard let date = release.date else { continue }
            if date.count == 7 {
                if date == month { thisMonth.append(release) }
                continue
            }
            guard let days = daysFromToday(date, today: today) else { continue }
            if days > 0 {
                if days <= releaseWindow { coming.append((release, days)) }
            } else if -days <= recentWindow || date.hasPrefix(month) || told?.names(release) == true {
                out.append((release, days))
            }
        }
        let byName = { (a: HomeRelease, b: HomeRelease) in
            a.name.localizedStandardCompare(b.name) == .orderedAscending
        }
        let lined = out.sorted { $0.1 != $1.1 ? $0.1 > $1.1 : byName($0.0, $1.0) }.map(\.0)
            + thisMonth.sorted(by: byName)
            + coming.sorted { $0.1 != $1.1 ? $0.1 < $1.1 : byName($0.0, $1.0) }.map(\.0)
        let done = discoveries.isEmpty
            ? needsRatingsMonth.map { [HomeHeroItem.needsRatings($0)] } ?? []
            : []
        let goal = discoveries.isEmpty ? selectionGoal.map { [HomeHeroItem.fewBooks($0)] } ?? [] : []
        // Never beside what says why no selection is made.
        let arriving = discoveries.isEmpty && done.isEmpty && goal.isEmpty
            ? arrivingMonth.map { [HomeHeroItem.arriving($0)] } ?? []
            : []
        let invite = [HomeHeroItem.prompt(.screenshot)]
        return (captureInvite == .first ? invite : [])
            + recommendations.map(HomeHeroItem.recommendation)
            + lined.map(HomeHeroItem.release) + discoveries.map(HomeHeroItem.discovery) + goal + arriving
            + popular.prefix(popularLimit).map(HomeHeroItem.popular) + done
            + (captureInvite == .last ? invite : [])
            + (prompt.map { [HomeHeroItem.prompt($0)] } ?? [])
    }

    /// The page a release alert opens on: the release it names, a recording
    /// before the book of the same title when it told a recording, else the
    /// newest one out. Nil when none is out.
    static func page(told focus: HeroFocus, in items: [HomeHeroItem], today: Date = .now) -> HomeHeroItem.ID? {
        let named = items.filter { item in
            guard case let .release(release) = item else { return false }
            return focus.names(release)
        }
        let exact = named.first { item in
            guard case let .release(release) = item else { return false }
            return (release.recordingTitle != nil) == focus.tellsRecording
        }
        return (exact ?? named.first)?.id ?? newestReleaseOut(in: items, today: today)
    }

    /// The page of the newest release out: the first release page, out ones
    /// leading. Nil when none is out.
    static func newestReleaseOut(in items: [HomeHeroItem], today: Date = .now) -> HomeHeroItem.ID? {
        items.first { item in
            guard case let .release(release) = item, let date = release.date else { return false }
            if date.count == 7 { return date == localMonth(today) }
            return (daysFromToday(date, today: today) ?? 1) <= 0
        }?.id
    }

    /// Whether a page at `index` is close enough to `currentIndex` to prefetch
    /// its community rating: the shown page and its immediate neighbours, so
    /// swiping never waits without firing a burst for every off-screen card.
    static func shouldPrefetchRating(at index: Int, currentIndex: Int) -> Bool {
        abs(index - currentIndex) <= 1
    }

    /// What a release's badge says, as near as the day allows: "Sortie
    /// aujourd'hui", "Sortie hier", "Sortie avant-hier", "Sortie cette
    /// semaine", "Sortie ce mois-ci", "Sortie en octobre" once that month is
    /// over, "Sort demain", "Sort mardi", and "Sort lundi prochain" once the
    /// day lies past the end of this calendar week.
    static func releaseBadge(_ date: String, today: Date = .now) -> String {
        guard date.count == 10, let days = daysFromToday(date, today: today) else {
            return date == localMonth(today)
                ? String(localized: "Sortie ce mois-ci")
                : String(localized: "Bientôt")
        }
        switch days {
        case 0: return String(localized: "Sortie aujourd'hui")
        case -1: return String(localized: "Sortie hier")
        case -2: return String(localized: "Sortie avant-hier")
        case -recentWindow ... -3: return String(localized: "Sortie cette semaine")
        // An alert tapped keeps its release in the line past the turn of the
        // month: the badge then names the month it came out in.
        case ..<0 where date.hasPrefix(localMonth(today)): return String(localized: "Sortie ce mois-ci")
        case ..<0:
            let day = Calendar.current.date(byAdding: .day, value: days, to: today) ?? today
            return String(localized: "Sortie en \(day.formatted(.dateTime.month(.wide)))")
        case 1: return String(localized: "Sort demain")
        default:
            let day = Calendar.current.date(byAdding: .day, value: days, to: today) ?? today
            let weekday = day.formatted(.dateTime.weekday(.wide))
            return Calendar.current.isDate(day, equalTo: today, toGranularity: .weekOfYear)
                ? String(localized: "Sort \(weekday)")
                : String(localized: "Sort \(weekday) prochain")
        }
    }

    /// Today's `YYYY-MM` on the phone's calendar, the one the days are told on.
    private static func localMonth(_ today: Date) -> String {
        let parts = Calendar.current.dateComponents([.year, .month], from: today)
        return String(format: "%04d-%02d", parts.year ?? 2026, parts.month ?? 1)
    }

    /// How many days a `YYYY-MM-DD` lies from today on the phone's calendar:
    /// negative once past.
    static func daysFromToday(_ date: String, today: Date = .now) -> Int? {
        let parts = date.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        let calendar = Calendar.current
        guard let day = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
        else { return nil }
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: today), to: day).day
    }
}

/// The top of the home screen on a phone, as the TV app opens: what came
/// out lately and what comes out this week, then the month's discoveries, one
/// page each, swiped sideways, every page over its own cover's colours. A page
/// sets the cover beside what it is — the badge, the title, who wrote it and
/// why, always in full — as the book page does, the way to it on Liquid Glass
/// under both and, for a discovery, the "+" that adds or awaits it and the
/// closed eye that turns it down; for a release, "Ne plus afficher".
/// The dots under it say where the reader stands. Its colours run up under the
/// bars, and it stops short enough for the books open now to show under it.
struct HomeHeroCarousel: View {
    /// Never empty.
    let items: [HomeHeroItem]
    let onOpenRelease: (HomeRelease) -> Void
    let onOpen: (Suggestion) -> Void
    /// Asks the server, and says whether it took the choice: the buttons
    /// change only then.
    let onChoice: (Suggestion, DiscoveryChoice) async -> Bool
    /// A popular book opened, on the page a book offered to discover opens on.
    var onOpenPopular: (AcclaimedBook) -> Void = { _ in }
    /// A choice from a popular book's buttons, answered as a discovery's.
    var onPopularChoice: (AcclaimedBook, DiscoveryChoice) async -> Bool = { _, _ in true }
    /// What the reader decided about each discovery, which its buttons say
    /// until they leave the page and the line moves on.
    let choices: DiscoveryChoices
    /// A release marked seen: the carousel no longer puts it forward.
    var onSeeRelease: (HomeRelease) -> Void = { _ in }
    /// The eye pressed again: the release comes back.
    var onUnseeRelease: (HomeRelease) -> Void = { _ in }
    /// A choice from a release's "+ Ajouter", or nil when its capsule takes
    /// it back. Answers whether the server took it: the button changes only
    /// then.
    var onTakeRelease: (HomeRelease, RecommendationTake?) async -> Bool = { _, _ in true }
    /// A release's author line: the author's page.
    var onOpenAuthor: (AuthorDestination) -> Void = { _ in }
    /// A recording's "Lu par" line: the narrator's page.
    var onOpenNarrator: (NarratorDestination) -> Void = { _ in }
    /// The scan of a whole shelf, from the page that counts the books missing.
    var onScanShelf: () -> Void = {}
    /// The books read, to rate them, from the page that asks for a rating:
    /// "Autre livre" once the last one finished is offered there.
    var onRate: () -> Void = {}
    /// The book finished last, rated straight from the page that asks for a
    /// rating: a tap on a star, not a trip to the shelf.
    var lastFinished: Book? = nil
    /// A star tapped on that page, through the same call as the book page's.
    var onRateBook: (Book, Double) -> Void = { _, _ in }
    /// A prompt's button: the connection or the invitation it asks for.
    var onPrompt: (HomePrompt) -> Void = { _ in }
    /// The closed eye on a prompt: turned down, or taken back. Answers
    /// whether the server took it: refused, the page stays.
    var onDismissPrompt: (HomePrompt, Bool) async -> Bool = { _, _ in true }
    /// A friend's recommendation opened: their copy's page, where it is added.
    var onOpenRecommendation: (ReceivedRecommendation) -> Void = { _ in }
    /// A choice from a recommendation's "+ Ajouter", or nil when its capsule
    /// takes the last one back. Answers whether the server took it: the
    /// button changes only then.
    var onTakeRecommendation: (ReceivedRecommendation, RecommendationTake?) async -> Bool = { _, _ in true }
    /// The closed eye on a recommendation: turned down, or taken back.
    /// Answers whether the server took it: refused, the page stays.
    var onDismissRecommendation: (ReceivedRecommendation, Bool) async -> Bool = { _, _ in true }
    /// A page whose book was turned down and not taken back in time: it
    /// leaves the line.
    var onHidden: (HomeHeroItem) -> Void = { _ in }
    /// How many books the month's selection is being chosen from, which the
    /// page that waits on it says.
    var bookCount = 0
    /// The cover whose colours a page without a book takes: the library's.
    var backdropCover: URL?
    /// `YYYY-MM` the discoveries were chosen for, which their badge names.
    var discoveryMonth = MonthlyDiscoveries.month(of: .now)
    /// How far the page is pulled down past its top: the backdrops grow by as
    /// much from their foot, so the pull never uncovers what lies above them.
    var pull = HeroPull()
    /// Changed when a release alert is tapped: the carousel turns to the
    /// release it told.
    var focus: HeroFocus?
    /// A larger cover and larger text, for an iPad.
    var isLarge = false
    /// How far each backdrop runs on under the carousel, behind what follows
    /// it: an iPad's figures, which the colours fade out after.
    var backdropDrop: CGFloat = 0

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var current: HomeHeroItem.ID?
    /// Bumped as pages leave or come in before the one shown: the pager stays
    /// on it.
    @State private var pagesPassed = 0
    /// The line as last laid out, which tells what a change does to the page
    /// shown.
    @State private var line = HeroLine()
    /// The alert already turned to: the task below runs again each time the
    /// home comes back on screen, and the page the reader left stays.
    @State private var turnedTo: HeroFocus?
    /// The stars just given on the rating page, drawn at once.
    @State private var givenRating: Double?
    /// The releases just marked seen, whose eye says « Masqué »: they leave
    /// the line once the white has filled it, or the reader leaves the page.
    @State private var seen: Set<HomeRelease.ID> = []
    /// The prompts just turned down, whose eye fills to say so.
    @State private var dismissedPrompts: Set<HomePrompt> = []
    /// What the reader just took of each recommendation and each release: their
    /// buttons say so until the reader leaves the page.
    @State private var takes = HeroTakes()
    /// The pages whose "+ Ajouter" has « Ne pas partager » ticked.
    @State private var hiddenTicks: Set<HomeHeroItem.ID> = []
    /// The film of a shared capture, and how many times it is still to play.
    @State private var captureDemo = CaptureDemoPlayback()
    /// The recommendations just turned down.
    @State private var dismissedRecommendations: Set<ReceivedRecommendation.ID> = []
    /// How tall each page's cover and text stand: the page shown sets the
    /// carousel's height, so a why is never cut and the buttons always sit
    /// as close under the cover as the dots under them.
    @State private var topHeights: [HomeHeroItem.ID: CGFloat] = [:]

    /// The cover's width: its height, half as much again, is the room a why
    /// of 25 words — the most the server writes — takes beside it.
    private static let phoneCoverWidth: CGFloat = 124
    private var coverWidth: CGFloat { isLarge ? 200 : Self.phoneCoverWidth }
    private var coverHeight: CGFloat { coverWidth * 1.5 }
    /// The blank covers of a page without a book, drawn for the phone's room.
    private var stackScale: CGFloat { 0.84 * coverWidth / Self.phoneCoverWidth }
    /// Above the cover, clear of the figures.
    private static let topPadding: CGFloat = 26
    /// Between the cover and the buttons.
    private static let buttonsGap: CGFloat = 22
    /// A large glass button's height.
    private static let buttonsHeight: CGFloat = 50
    /// Under the buttons: the dots, then the room before the rows.
    private static let dotsGap: CGFloat = 22
    private static let bottomPadding: CGFloat = 2
    private static let dotsHeight: CGFloat = 7
    /// How far each backdrop runs up past its page, under the bars and the
    /// status bar.
    private static let backdropRise: CGFloat = 400
    /// How tall the fade into the page is: long and eased, so the colours
    /// melt into it rather than stop at a line.
    private static let fadeHeight: CGFloat = 240

    /// How tall the carousel stands: the page shown's cover and text, the
    /// buttons and the dots. A short page no longer takes the tallest one's
    /// room, which left a gap between its cover and its buttons.
    private var height: CGFloat {
        let top = max(coverHeight, shownID.flatMap { topHeights[$0] } ?? 0)
        // On an iPad the buttons stand beside the cover, within its height.
        let hasButtons = items.first { $0.id == shownID }?.hasButtons ?? true
        let buttons = isLarge || !hasButtons ? 0 : Self.buttonsGap + Self.buttonsHeight
        return Self.topPadding + top + buttons + Self.dotsGap + Self.dotsHeight + Self.bottomPadding
    }

    var body: some View {
        ScrollView(.horizontal) {
            // Not lazy: every page is measured, so its height is known
            // before the reader swipes to it.
            HStack(spacing: 0) {
                ForEach(items) { item in
                    Group {
                        switch item {
                        case let .recommendation(recommendation): recommendationPage(recommendation, id: item.id)
                        case let .release(release): releasePage(release, id: item.id)
                        case let .discovery(suggestion): discoveryPage(suggestion, id: item.id)
                        case let .popular(book): popularPage(book, id: item.id)
                        case let .needsRatings(month):
                            if let book = lastFinished, book.rating == nil {
                                rateLastPage(book, month: month, id: item.id)
                            } else {
                                needsRatingsPage(month, id: item.id)
                            }
                        case let .fewBooks(goal): fewBooksPage(goal, id: item.id)
                        case let .arriving(month): arrivingPage(month, id: item.id)
                        case let .prompt(prompt): promptPage(prompt, id: item.id)
                        }
                    }
                    // As tall as the carousel, which follows the page shown.
                    .containerRelativeFrame(.horizontal)
                    .frame(height: height)
                    .transition(item.transition(shown: shownID))
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollIndicators(.hidden)
        .scrollPosition(id: $current)
        .modifier(PageHeld(shown: current, pagesPassed: pagesPassed))
        // Unseen from a page further on, which must not slide off. Around the
        // pager too: it ignores being put back while the change is animated.
        .transaction(value: items.map(\.id)) { change in
            guard shownLine.shifts(from: line) else { return }
            change.animation = nil
            change.disablesAnimations = true
        }
        // The page shown left from elsewhere — its book turned down on its
        // own page, a reload: the one standing in its place is shown.
        .onChange(of: shownLine, initial: true) { before, after in
            line = after
            let (old, new) = (before.pages, after.pages)
            guard old != new else { return }
            forgetTakes(ofPagesBack: Set(new).subtracting(old))
            if after.shifts(from: before) { pagesPassed += 1 }
            guard let shown = current, !new.contains(shown), let index = old.firstIndex(of: shown) else { return }
            let next = new.isEmpty ? nil : new[min(index, new.count - 1)]
            // The wait over, the first discovery stands where it stood: turned
            // to, the pager would pass by the next ones on its way.
            guard items.first(where: { $0.id == next })?.isDiscovery == true, shown.hasPrefix(HomeHeroItem.arrivingPrefix)
            else { return current = next }
            var still = Transaction()
            still.disablesAnimations = true
            withTransaction(still) { current = next }
        }
        .task(id: focus) {
            guard let focus, focus != turnedTo else { return }
            turnedTo = focus
            guard let release = HomeHeroItem.page(told: focus, in: items) else { return }
            // Once the pages are laid out: set at once, the pager ignores it.
            try? await Task.sleep(for: .milliseconds(350))
            withAnimation(.smooth(duration: 0.55)) { current = release }
        }
        #if DEBUG
        .task {
            guard Showcase.heroOpensOnPopular else { return }
            // Once the pages are laid out: set at once, the pager ignores it.
            try? await Task.sleep(for: .seconds(1))
            current = items.first { if case .popular = $0 { true } else { false } }?.id
        }
        // The App Store preview turns the pages itself.
        .onShowcaseDemo("hero-next") { _ in
            let shown = items.firstIndex { $0.id == (current ?? items.first?.id) } ?? 0
            guard items.indices.contains(shown + 1) else { return }
            withAnimation(.smooth(duration: 0.55)) { current = items[shown + 1].id }
        }
        #endif
        // The backdrops run up under the bars, past the pager's frame.
        .scrollClipDisabled()
        .frame(height: height)
        .animation(.snappy, value: height)
        .overlay(alignment: .bottom) {
            if items.count > 1 {
                PageDots(count: items.count, index: currentIndex)
                    .padding(.bottom, Self.bottomPadding)
                    .modifier(PinnedWhilePulled(pull: pull))
            }
        }
        .accessibilityIdentifier("home-discovery")
    }

    /// The page in sight: the first one until the reader swipes.
    private var shownID: HomeHeroItem.ID? { current ?? items.first?.id }

    private var currentIndex: Int {
        items.firstIndex { $0.id == current } ?? 0
    }

    private func isNearShown(_ id: HomeHeroItem.ID) -> Bool {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return false }
        return HomeHeroItem.shouldPrefetchRating(at: index, currentIndex: currentIndex)
    }

    /// How much of a row's words its width holds.
    private enum RowFit {
        /// "+ Ajouter" and « Masqué » in words.
        case words
        /// The round "+": a 375-pt iPhone in French, a larger text size.
        case roundAdd
        /// « Masqué » left to its eye too: the largest text sizes.
        case icons
    }

    /// No choice made: what a row at rest is measured with.
    private static let untouched = DiscoveryChoices()

    /// A page's buttons, to the left edge as on every book page. The widest
    /// row is measured at rest whatever its state: once "+ Ajouter" has left
    /// it, it would fit again where the round one was drawn, and swapping one
    /// row for the other blurs every button instead of widening the eye.
    private func buttonsRow(@ViewBuilder _ row: (_ fit: RowFit, _ isAtRest: Bool) -> some View) -> some View {
        ViewThatFits(in: .horizontal) {
            ZStack(alignment: .leading) {
                row(.words, true).hidden()
                row(.words, false)
            }
            row(.roundAdd, false)
            row(.icons, false)
        }
        .controlSize(.large)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var shownLine: HeroLine { .init(pages: items.map(\.id), shown: current) }

    /// What a page's eye does once pressed: the fill moves while the page is
    /// the one shown, then the page leaves.
    private func hiding(_ item: HomeHeroItem, showsWord: Bool = true) -> ActionToggle.Hiding {
        .init(showsWord: showsWord, isShown: item.id == (current ?? items.first?.id)) { hide(item) }
    }

    /// The page shown leaves the line and the next one slides into its place;
    /// one the reader has swiped past goes unseen.
    /// The last one is first left for the one before: taken out from under
    /// the reader, the pager would stand past its end.
    private func hide(_ item: HomeHeroItem) {
        guard let index = items.firstIndex(where: { $0.id == item.id }), items.count > 1 else {
            return withAnimation(.smooth) { onHidden(item) }
        }
        // Swiped past: it goes from beside the page shown, which stays put.
        guard item.id == shownID else {
            var still = Transaction()
            still.disablesAnimations = true
            return withTransaction(still) {
                onHidden(item)
                pagesPassed += 1
            }
        }
        let slide: Animation? = reduceMotion ? nil : .smooth(duration: 0.55)
        guard index + 1 < items.count else {
            withAnimation(slide) { current = items[index - 1].id }
            Task {
                try? await Task.sleep(for: .milliseconds(600))
                // Swiped back to meanwhile: its fill starts over there.
                guard current != item.id else { return }
                withAnimation(.smooth) { onHidden(item) }
            }
            return
        }
        let next = items[index + 1].id
        withAnimation(slide) {
            onHidden(item)
            current = next
        }
    }

    /// A page that had left with a choice and is put forward again starts
    /// afresh: what was made of it was undone since.
    private func forgetTakes(ofPagesBack ids: Set<HomeHeroItem.ID>) {
        for item in items where ids.contains(item.id) {
            switch item {
            case .release, .recommendation:
                takes.forget(item.id)
                hiddenTicks.remove(item.id)
            case let .discovery(suggestion): choices.forgetTaken(suggestion.id)
            case let .popular(book): choices.forgetTaken(book.id)
            case .needsRatings, .fewBooks, .arriving, .prompt: break
            }
        }
    }

    // MARK: - Pages

    private func setDismissed(_ prompt: HomePrompt, _ dismissed: Bool) {
        withAnimation(.snappy) {
            if dismissed { _ = dismissedPrompts.insert(prompt) } else { _ = dismissedPrompts.remove(prompt) }
        }
    }

    /// The days left before a release not out yet: "3 jours". Nil once it is
    /// out, or when its day is not known.
    private static func countdown(_ release: HomeRelease) -> String? {
        guard let date = release.date, date.count == 10,
              let days = HomeHeroItem.daysFromToday(date), days > 0
        else { return nil }
        return ReleaseDateText.countdown(date)
    }

    /// A volume or an edition just out or due this week, how near in the
    /// badge as the TV app announces a new season, and its saga in place of
    /// a why.
    private func releasePage(_ release: HomeRelease, id: HomeHeroItem.ID) -> some View {
        let tile = HomePage.releaseTile(release)
        let isSeen = seen.contains(release.id)
        // The tome said again under a title that carries it ("Frieren, tome
        // 15") says nothing.
        let volume = tile.series.flatMap { series in
            tile.title.localizedCaseInsensitiveContains(series.name) ? nil : series.volume
        }
        .map { String(localized: "Tome \($0)") }
        return page(
            id: id,
            cover: tile,
            badge: release.date.map { HomeHeroItem.releaseBadge($0) } ?? String(localized: "Bientôt"),
            title: tile.title,
            meta: volume,
            // The series named again under a title that already carries it
            // ("Frieren, tome 15") says nothing.
            reason: tile.series.flatMap { tile.title.localizedCaseInsensitiveContains($0.name) ? nil : $0.name },
            countdown: Self.countdown(release),
            // To come or just out: the badge says "ce mois-ci", the leaf the day.
            leafDate: release.date.flatMap {
                $0.count == 10 && (ReleaseDateText.isUpcoming($0) || ReleaseDateText.isRecentDay($0)) ? $0 : nil
            },
            isOnWishlist: release.awaitedState != nil,
            isTurnedDown: isSeen,
            onOpen: { onOpenRelease(release) }
        ) {
            buttonsRow { fit, isAtRest in
                releaseButtons(release, isSeen: isSeen && !isAtRest, fit: fit, isAtRest: isAtRest)
            }
        }
    }

    /// "Voir la sortie", white, then "+ Ajouter" on glass with the menu every
    /// book the reader does not hold opens, then the closed eye alone, which
    /// takes the release out of the line; all three to the left. No
    /// GlassEffectContainer: a menu opened from inside one loses a moving tap
    /// on a row over a neighbouring button.
    private func releaseButtons(
        _ release: HomeRelease, isSeen: Bool, fit: RowFit, isAtRest: Bool
    ) -> some View {
        let item = HomeHeroItem.release(release)
        let done = isAtRest ? release.awaitedState : takes.state(of: item.id, server: release.awaitedState)
        let isTakenHere = !isAtRest && takes.isTakenHere(item.id)
        let isRound = fit != .words
        return HStack(spacing: 12) {
            Button { onOpenRelease(release) } label: {
                // At its own width, as "Découvrir": a full-width button
                // weighed on the page.
                Label("Voir la sortie", systemImage: "calendar")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            .buttonStyle(.heroProminent)
            if !isSeen {
                AddMenuButton(
                    size: .page,
                    isRound: isRound,
                    isGlass: true,
                    // A choice made here takes the eye's room for its word,
                    // where the row holds it.
                    saysDoneByIcon: isTakenHere ? fit == .icons : isRound,
                    done: done,
                    isDisabled: done == nil && release.draft == nil,
                    refusals: takes.refusals[item.id] ?? 0,
                    onUndo: done == nil ? nil : { take(release, nil) }
                ) {
                    BookAddMenuItems(
                        formats: release.takenFormats,
                        owned: false,
                        awaitable: [],
                        hidden: hiddenTick(of: item.id),
                        onAdd: { status, format, hidden in take(release, .add(status, format, hidden: hidden)) },
                        onAwait: { format in take(release, .awaitEdition(format)) },
                        onWish: { format in take(release, .wish(format)) },
                        // A recording announced is wished for as it is.
                        language: release.draft.flatMap { $0.format == .audiobook ? nil : $0.language },
                        onKnown: { take(release, .known($0)) }
                    )
                }
                .accessibilityIdentifier("home-release-add")
                .transition(.addMenuLeaving)
            }
            // Pressed, it widens into « Masqué », which the white fills until
            // the release leaves; pressed again, the release comes back. Gone once
            // a choice is made beside it: the release leaves anyway.
            if !isTakenHere {
                ActionToggle(
                    isOn: isSeen,
                    symbol: "eye.slash",
                    turnOnLabel: "Ne plus afficher",
                    turnOffLabel: "Afficher à nouveau",
                    size: 50,
                    gesture: .blink,
                    hiding: hiding(item, showsWord: fit != .icons)
                ) { hide in
                    if hide {
                        withAnimation(.snappy) { _ = self.seen.insert(release.id) }
                        onSeeRelease(release)
                    } else {
                        withAnimation(.snappy) { _ = self.seen.remove(release.id) }
                        onUnseeRelease(release)
                    }
                }
                .accessibilityIdentifier("home-release-seen")
                .transition(.addMenuLeaving)
            }
        }
    }

    /// « Ne pas partager » in a page's "+ Ajouter": each page keeps its own
    /// tick, outside the menu that shows it, until its choice is taken back
    /// or the page comes back to the line.
    private func hiddenTick(of id: HomeHeroItem.ID) -> Binding<Bool> {
        Binding(
            get: { hiddenTicks.contains(id) },
            set: { isOn in
                if isOn { hiddenTicks.insert(id) } else { hiddenTicks.remove(id) }
            }
        )
    }

    /// A choice from a release's menu, or nil to take the last one back.
    private func take(_ release: HomeRelease, _ choice: RecommendationTake?) {
        // A choice taken back takes its tick with it.
        if choice == nil { hiddenTicks.remove(HomeHeroItem.release(release).id) }
        takes.take(HomeHeroItem.release(release).id, choice) { await onTakeRelease(release, $0) }
    }

    /// A book a friend pressed on the reader: their face and first name in the
    /// badge, the title and author, then their words in a bubble as Messages
    /// draws a friend's; "+ Ajouter", the one button of every book the reader
    /// does not hold, at its own width, and the barred eye that turns it down.
    private func recommendationPage(_ recommendation: ReceivedRecommendation, id: HomeHeroItem.ID) -> some View {
        let isDismissed = dismissedRecommendations.contains(recommendation.id)
        let open = { onOpenRecommendation(recommendation) }
        return layout(id: id) {
            Button(action: open) {
                BookCover(book: recommendation.cover, width: coverWidth, showsAudioTag: false, isBound: true)
                    .saturation(isDismissed ? 0 : 1)
                    .shadow(color: .black.opacity(0.5), radius: 18, y: 12)
            }
            .buttonStyle(.plain)
        } side: {
            Button(action: open) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 6) {
                        AccountAvatarView(avatar: recommendation.avatar, firstName: recommendation.friendName, size: 22)
                        Text("Conseillé par \(recommendation.friendName)")
                            .font(.footnote.weight(.semibold))
                            .lineLimit(1)
                    }
                    .padding(.leading, 3)
                    .padding(.trailing, 10)
                    .padding(.vertical, 3)
                    .glassEffect(.clear, in: .capsule)
                    Text(recommendation.title)
                        .font(.title2.weight(.bold))
                        .lineLimit(3)
                        .minimumScaleFactor(0.8)
                        .padding(.top, 10)
                    peopleLines(recommendation.cover)
                    let tags = CoverTags(book: recommendation.cover, isFrosted: false)
                    if !tags.isEmpty { tags.padding(.top, 8) }
                    Text("Je te le conseille.")
                        .font(.subheadline)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(Color.primary.opacity(0.16), in: BubbleShape(tailOnTrailingEdge: false))
                        .padding(.leading, 6)
                        .padding(.top, 10)
                }
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
        } buttons: {
            // No GlassEffectContainer: a menu opened from inside one loses a
            // moving tap on a row over a neighbouring button.
            HStack(spacing: 12) {
                let done = takes.state(of: id, server: serverState(recommendation))
                let isTakenHere = takes.isTakenHere(id)
                if !isDismissed {
                    AddMenuButton(
                        size: .page,
                        done: done,
                        refusals: takes.refusals[id] ?? 0,
                        // Only a choice made from here is taken back from
                        // here: the server's own "in the wish list" names no
                        // wish to remove.
                        onUndo: isTakenHere ? { take(recommendation, nil) } : nil
                    ) {
                        BookAddMenuItems(
                            formats: recommendation.format.takenAs,
                            owned: false,
                            awaitable: recommendation.awaitableFormats,
                            hidden: hiddenTick(of: id),
                            onAdd: { status, format, hidden in take(recommendation, .add(status, format, hidden: hidden)) },
                            onAwait: { format in take(recommendation, .awaitEdition(format)) },
                            onWish: { format in take(recommendation, .wish(format)) },
                            wishable: recommendation.wishableFormats,
                            onKnown: { take(recommendation, .known($0)) }
                        )
                    }
                    .accessibilityIdentifier("home-recommendation-add")
                    .transition(.addMenuLeaving)
                }
                if !isTakenHere {
                    NotInterestedToggle(
                        isOn: isDismissed,
                        size: .page,
                        hiding: hiding(.recommendation(recommendation))
                    ) { dismissed in
                        await turnDown(recommendation, dismissed)
                    }
                    .disabled(done != nil && !isDismissed)
                    .opacity(done != nil && !isDismissed ? 0.45 : 1)
                    .accessibilityIdentifier("home-recommendation-dismiss")
                    .transition(.addMenuLeaving)
                }
            }
            // The row keeps to the left edge, as on every book page.
            .frame(maxWidth: .infinity, alignment: .leading)
            .controlSize(.large)
        }
        .background { pageBackdrop(recommendation.coverURL).saturation(isDismissed ? 0 : 1) }
        .animation(.smooth, value: isDismissed)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-recommendation")
    }

    /// What the server knows of a recommendation: held already, or on the wish
    /// list.
    private func serverState(_ recommendation: ReceivedRecommendation) -> TakenState? {
        if recommendation.inLibrary { return .owned }
        return recommendation.wished ? .wished : nil
    }

    /// A choice from the menu, or nil to take the last one back.
    private func take(_ recommendation: ReceivedRecommendation, _ choice: RecommendationTake?) {
        if choice == nil { hiddenTicks.remove(HomeHeroItem.recommendation(recommendation).id) }
        takes.take(HomeHeroItem.recommendation(recommendation).id, choice) {
            await onTakeRecommendation(recommendation, $0)
        }
    }

    /// The eye: turned down, or taken back, at once; refused, it goes back
    /// and the button shakes.
    private func turnDown(_ recommendation: ReceivedRecommendation, _ dismissed: Bool) async {
        setDismissed(recommendation, dismissed)
        if !(await onDismissRecommendation(recommendation, dismissed)) {
            setDismissed(recommendation, !dismissed)
        }
    }

    private func setDismissed(_ recommendation: ReceivedRecommendation, _ dismissed: Bool) {
        withAnimation(.snappy) {
            if dismissed { _ = dismissedRecommendations.insert(recommendation.id) } else {
                _ = dismissedRecommendations.remove(recommendation.id)
            }
        }
    }

    private func discoveryPage(_ suggestion: Suggestion, id: HomeHeroItem.ID) -> some View {
        page(
            id: id,
            cover: suggestion.tile,
            badge: MonthlyDiscoveries.badge(month: discoveryMonth),
            title: suggestion.title,
            reason: nil,
            ratingAsked: suggestion.cover,
            whyChosen: suggestion,
            isTurnedDown: choices.isTurnedDown(suggestion),
            onOpen: { onOpen(suggestion) }
        ) {
            buttonsRow { fit, isAtRest in
                discoveryButtons(suggestion, choices: isAtRest ? Self.untouched : choices, fit: fit)
            }
        }
    }

    /// A popular book, as a discovery: its genre in the badge, the readers'
    /// rating under its author as its page draws it.
    private func popularPage(_ book: AcclaimedBook, id: HomeHeroItem.ID) -> some View {
        page(
            id: id,
            cover: book.cover,
            badge: String(localized: "Populaire · \(book.genre.shortLabel)"),
            title: book.title,
            reason: nil,
            rating: CommunityRating(stars: book.stars, count: book.ratingsCount),
            isTurnedDown: choices.isTurnedDown(book),
            onOpen: { onOpenPopular(book) }
        ) {
            buttonsRow { fit, isAtRest in
                popularButtons(book, choices: isAtRest ? Self.untouched : choices, fit: fit)
            }
        }
    }

    /// "Découvrir", white, then the book's own buttons on glass.
    private func popularButtons(_ book: AcclaimedBook, choices: DiscoveryChoices, fit: RowFit) -> some View {
        HStack(spacing: 12) {
            Button { onOpenPopular(book) } label: {
                Label("Découvrir", systemImage: "sparkles")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            .buttonStyle(.heroProminent)
            DiscoveryButtons(
                item: book, choices: choices, onChoice: onPopularChoice, look: fit == .words ? .hero : .round,
                hiding: hiding(.popular(book), showsWord: fit != .icons)
            )
        }
    }

    /// "Découvrir", white, then the discovery's own buttons on glass.
    private func discoveryButtons(_ suggestion: Suggestion, choices: DiscoveryChoices, fit: RowFit) -> some View {
        // No GlassEffectContainer: a menu opened from inside one loses a
        // moving tap on a row over a neighbouring button.
        HStack(spacing: 12) {
            Button { onOpen(suggestion) } label: {
                // At its own width: a full-width button weighed on the page.
                Label("Découvrir", systemImage: "sparkles")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            // Not .glassProminent: its interactive glass swells under the
            // finger pressing a row of a menu lying over it, whatever
            // takes the touch.
            .buttonStyle(.heroProminent)
            DiscoveryButtons(
                item: suggestion, choices: choices, onChoice: onChoice, look: fit == .words ? .hero : .round,
                hiding: hiding(.discovery(suggestion), showsWord: fit != .icons)
            )
        }
    }

    /// Nothing on the shelf rated, and a book finished: the page asks for its
    /// stars there and then, five outlined stars a tap fills, the book's
    /// cover and title in place of a blank one. "Autre livre" opens the books
    /// read, to rate another.
    private func rateLastPage(_ book: Book, month: String, id: HomeHeroItem.ID) -> some View {
        layout(id: id) {
            BookCover(book: book, width: coverWidth, showsAudioTag: false, isBound: true)
                .shadow(color: .black.opacity(0.5), radius: 18, y: 12)
        } side: {
            Text(MonthlyDiscoveries.title(month: month))
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
            Text(book.title)
                .font(.title2.weight(.bold))
                .lineLimit(3)
                .minimumScaleFactor(0.8)
                .padding(.top, 10)
            peopleLines(book)
            if let finishedAt = book.finishedAt {
                Text(PosterLabel.readOn(finishedAt, now: .now))
                    .font(.subheadline)
                    .foregroundStyle(Color.primary.opacity(0.85))
                    .padding(.top, 3)
            }
            let tags = CoverTags(book: book, isFrosted: false)
            if !tags.isEmpty { tags.padding(.top, 8) }
            Text("Qu'en avez-vous pensé ?")
                .font(.subheadline)
                .foregroundStyle(.heroInk(0.7))
                .padding(.top, 8)
            rateRow(book)
                .padding(.top, 6)
                .padding(.leading, -8)
        } buttons: {
            Button(action: onRate) {
                Label("Autre livre", systemImage: "text.alignleft")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            .buttonStyle(.actionGlass)
            .controlSize(.large)
            .accessibilityIdentifier("home-needs-ratings-other")
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background { pageBackdrop(book.coverURL) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-needs-ratings")
    }

    /// Five stars, each its own 40 pt button: tapped, the stars up to it fill
    /// and the rating leaves for the server.
    private func rateRow(_ book: Book) -> some View {
        HStack(spacing: 2) {
            ForEach(1...5, id: \.self) { star in
                let isOn = Double(star) <= (givenRating ?? 0)
                Button {
                    withAnimation(.snappy) { givenRating = Double(star) }
                    onRateBook(book, Double(star))
                } label: {
                    Image(systemName: isOn ? "star.fill" : "star")
                        .font(.system(size: 26, weight: .regular))
                        .contentTransition(.symbolEffect(.replace))
                        .frame(width: 40, height: 40)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(star == 1 ? "1 étoile" : "\(star) étoiles"))
                .accessibilityAddTraits(isOn ? .isSelected : [])
            }
        }
        .sensoryFeedback(.success, trigger: givenRating)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-needs-ratings-stars")
    }

    /// Nothing on the shelf rated, so the month's selection has nothing to go
    /// on: where the cover would stand, a blank one carrying a star; beside
    /// it the month, what the choice needs; under both, the way to the books
    /// read, to rate them.
    private func needsRatingsPage(_ month: String, id: HomeHeroItem.ID) -> some View {
        layout(id: id) {
            DoneStack(symbol: "star.fill")
                .scaleEffect(stackScale)
                .frame(width: coverWidth, height: coverHeight)
        } side: {
            Text(MonthlyDiscoveries.title(month: month))
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
            Text("Notez vos lectures")
                .font(.title2.weight(.bold))
                .padding(.top, 10)
            Text("Donnez des étoiles ou un cœur à vos lectures pour recevoir vos livres du mois")
                .font(.subheadline)
                .foregroundStyle(.heroInk(0.75))
                // Always in full: the carousel grows to the page's height.
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8)
        } buttons: {
            Button(action: onRate) {
                Label("Noter mes lectures", systemImage: "star.fill")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            .buttonStyle(.actionPrimary)
            .controlSize(.large)
            .accessibilityIdentifier("home-needs-ratings-rate")
            // The row keeps to the left edge, as the discovery's does.
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background { pageBackdrop(backdropCover) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-needs-ratings")
    }

    /// A shelf just begun: where the cover would stand, how far the shelf is
    /// from its first selection; beside it the month and what the selection
    /// will bring; under both, the scan that fills the shelf in one photo.
    private func fewBooksPage(_ goal: SelectionGoal, id: HomeHeroItem.ID) -> some View {
        layout(id: id) {
            SelectionGoalStack(held: goal.held, required: goal.required, isShown: shownID == id)
                .scaleEffect(stackScale)
                .frame(width: coverWidth, height: coverHeight)
        } side: {
            Text(MonthlyDiscoveries.title(month: goal.month))
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
            Text("Vos livres du mois")
                .font(.title2.weight(.bold))
                .padding(.top, 10)
            Text("Des lectures choisies d'après vos goûts, chaque mois, dès que la bibliothèque compte \(goal.required) livres.")
                .font(.subheadline)
                .foregroundStyle(.heroInk(0.75))
                // Always in full: the carousel grows to the page's height.
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8)
        } buttons: {
            Button(action: onScanShelf) {
                Label("Scanner une étagère", systemImage: "books.vertical.fill")
                    .font(.headline)
                    .lineLimit(1)
                    .fixedSize()
            }
            .buttonStyle(.actionPrimary)
            .controlSize(.large)
            .accessibilityIdentifier("home-few-books-scan")
            // The row keeps to the left edge, as the discovery's does.
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background { pageBackdrop(backdropCover) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-few-books")
    }

    /// The month's selection being made: where the cover would stand, the
    /// blank covers carrying the spinner; beside it the month, that its books
    /// are coming, and how long that takes. Nothing to press: the first
    /// discovery takes its place.
    private func arrivingPage(_ month: String, id: HomeHeroItem.ID) -> some View {
        layout(id: id, hasButtons: false) {
            DoneStack(mark: .waiting)
                .scaleEffect(stackScale)
                .frame(width: coverWidth, height: coverHeight)
        } side: {
            Text(MonthlyDiscoveries.title(month: month))
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
            Text(MonthlyDiscoveries.arrivingTitle(month: month))
                .font(.title2.weight(.bold))
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 10)
            Text("Choisis d’après vos \(bookCount) livres, ils s’afficheront ici dans une minute environ.")
                .font(.subheadline)
                .foregroundStyle(.heroInk(0.75))
                // Always in full: the carousel grows to the page's height.
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8)
        } buttons: {
            EmptyView()
        }
        .background { pageBackdrop(backdropCover) }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("home-arriving")
    }

    /// Something the reader has not set up yet, sold in a line: where the
    /// cover would stand, the blank covers carrying the service's logo or the
    /// friend's symbol, or the film of a capture shared; beside it what it
    /// brings; under both, the way to it and the closed eye that turns it down
    /// for good, on every device.
    private func promptPage(_ prompt: HomePrompt, id: HomeHeroItem.ID) -> some View {
        let isDismissed = dismissedPrompts.contains(prompt)
        return layout(id: id) {
            Group {
                if let mark = prompt.mark {
                    DoneStack(mark: mark)
                        .scaleEffect(stackScale)
                        .frame(width: coverWidth, height: coverHeight)
                } else {
                    CaptureShareDemo(playback: captureDemo, isShown: shownID == id && !isDismissed, width: coverWidth)
                }
            }
            .saturation(isDismissed ? 0 : 1)
        } side: {
            PromptBadge(title: prompt.badge, logo: prompt.badgeLogo)
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
            Text(prompt.title)
                .font(.title2.weight(.bold))
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 10)
            Group {
                if let pitch = prompt.pitch {
                    Text(pitch)
                        .foregroundStyle(.heroInk(0.75))
                        // Always in full: the carousel grows to the page's height.
                        .fixedSize(horizontal: false, vertical: true)
                } else {
                    CaptureSharePitch(playback: captureDemo)
                }
            }
            .font(.subheadline)
            .padding(.top, 8)
        } buttons: {
            // No GlassEffectContainer: it would draw the eye's glass over the
            // white that fills it.
            HStack(spacing: 12) {
                Button { onPrompt(prompt) } label: {
                    Text(prompt.action)
                        .font(.headline)
                        .lineLimit(1)
                        .fixedSize()
                }
                .buttonStyle(.actionPrimary)
                .accessibilityIdentifier("home-prompt-action")
                // Turned down, the eye widens into « Masqué »; pressed
                // again in time, the prompt comes back.
                ActionToggle(
                    isOn: isDismissed,
                    symbol: "eye.slash",
                    turnOnLabel: "Pas intéressé",
                    turnOffLabel: "Plus intéressé",
                    gesture: .blink,
                    hiding: hiding(.prompt(prompt))
                ) { dismissed in
                    setDismissed(prompt, dismissed)
                    if !(await onDismissPrompt(prompt, dismissed)) { setDismissed(prompt, !dismissed) }
                }
                .accessibilityIdentifier("home-prompt-dismiss")
            }
            .controlSize(.large)
            // The row keeps to the left edge, as the discovery's does.
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background { pageBackdrop(backdropCover).saturation(isDismissed ? 0 : 1) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home-prompt-\(prompt.rawValue)")
    }

    /// A page as the book page draws its head: the cover, and beside it the
    /// badge, the title, what it is and why, then the buttons under both,
    /// over the cover's colours.
    private func page(
        id: HomeHeroItem.ID,
        cover: Book,
        badge: String,
        title: String,
        /// Under who wrote it and who reads it: the tome.
        meta: String? = nil,
        reason: String?,
        rating: CommunityRating? = nil,
        /// A book whose readers' line is asked once the page is drawn.
        ratingAsked: Book? = nil,
        whyChosen: Suggestion? = nil,
        countdown: String? = nil,
        leafDate: String? = nil,
        /// Put forward because the reader awaits it: said under the author.
        isOnWishlist: Bool = false,
        isTurnedDown: Bool = false,
        onOpen: @escaping () -> Void,
        @ViewBuilder buttons: () -> some View
    ) -> some View {
        layout(id: id, leafDate: leafDate) {
            Button(action: onOpen) {
                BookCover(book: cover, width: coverWidth, showsAudioTag: false, isBound: true)
                    // Turned down from the eye: black and white, as on its page.
                    .saturation(isTurnedDown ? 0 : 1)
                    .shadow(color: .black.opacity(0.5), radius: 18, y: 12)
            }
            .buttonStyle(.plain)
        } side: {
            Button(action: onOpen) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(badge)
                        .font(.footnote.weight(.semibold))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .glassEffect(.clear, in: .capsule)
                    // Set as the book page sets its title.
                    Text(title)
                        .font(.title2.weight(.bold))
                        .lineLimit(3)
                        .minimumScaleFactor(0.8)
                        .padding(.top, 10)
                    peopleLines(cover)
                    if let meta {
                        Text(meta)
                            .font(.subheadline)
                            .foregroundStyle(Color.primary.opacity(0.85))
                            .lineLimit(2)
                            .padding(.top, 3)
                    }
                    if isOnWishlist {
                        WishlistLine(font: .subheadline)
                            .foregroundStyle(Color.primary.opacity(0.85))
                            .padding(.top, 5)
                    }
                    if let rating {
                        CommunityRatingLine(rating: rating)
                            .padding(.top, 6)
                    } else if let ratingAsked {
                        LookedUpCommunityRatingLine(book: ratingAsked, topPadding: 6, active: isNearShown(id))
                    }
                    // Always in full: the carousel grows to the longest.
                    if let reason, !reason.isEmpty {
                        Text(reason)
                            .font(.subheadline)
                            .foregroundStyle(.heroInk(0.7))
                            .lineSpacing(2)
                            .padding(.top, 8)
                    }
                    // A discovery says why at a glance — the reader's own
                    // books — within the cover's height; the full sentence
                    // stays on its page.
                    if let whyChosen {
                        SuggestionWhyLine(suggestion: whyChosen)
                            .padding(.top, 10)
                    }
                    // A recording, a foreign edition and the days left, in
                    // outlined tags at the foot of the text, as the book page
                    // sets them. Clear over the hero's colours.
                    let tags = CoverTags(book: cover, isFrosted: false)
                    if !tags.isEmpty || countdown != nil {
                        HStack(spacing: 4) {
                            tags
                            if let countdown {
                                OutlinedTag(text: countdown, isFrosted: false)
                            }
                        }
                        .padding(.top, 10)
                    }
                }
                // Room for the calendar leaf in the corner.
                .padding(.trailing, leafDate == nil ? 0 : 58)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
        } buttons: {
            buttons()
        }
        .background { pageBackdrop(cover.coverURL).saturation(isTurnedDown ? 0 : 1) }
        .animation(.smooth, value: isTurnedDown)
    }

    /// Who wrote it and who reads it, drawn and opened as the book page does.
    @ViewBuilder
    private func peopleLines(_ book: Book) -> some View {
        if !book.authors.isEmpty {
            BookAuthorLine(book: book, onOpen: onOpenAuthor)
                .padding(.top, 5)
        }
        if book.narratorLine != nil {
            BookNarratorLine(book: book, onOpen: onOpenNarrator)
                .padding(.top, 3)
        }
    }

    /// A page's cover colours, up under the bars and the status bar.
    private func pageBackdrop(_ url: URL?) -> some View {
        CoverBackdrop(url: url, fadeHeight: Self.fadeHeight)
            .padding(.top, -Self.backdropRise)
            .padding(.bottom, -backdropDrop)
            // Pulled down, the backdrop grows from its foot as the TV app's
            // artwork does: its top stays above the screen, where the blurred
            // cover turns to other colours — a red band showed through the
            // pull.
            .modifier(PullGrowth(pull: pull, height: height + Self.backdropRise + backdropDrop))
            // Grown, it stays within its page's width: the next page's spread
            // over the one shown, a band of its colours down the right edge.
            .clipShape(PageColumn())
    }

    /// Every page's frame: the cover and its side held at the top, both
    /// measured, the buttons at the foot over the dots; on an iPad at the
    /// foot of the side, where a short text leaves the cover's height free.
    private func layout(
        id: HomeHeroItem.ID,
        leafDate: String? = nil,
        hasButtons: Bool = true,
        @ViewBuilder cover: () -> some View,
        @ViewBuilder side: () -> some View,
        @ViewBuilder buttons: () -> some View
    ) -> some View {
        VStack(spacing: 0) {
            HStack(alignment: .top, spacing: isLarge ? 28 : 18) {
                cover()
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 0) { side() }
                        .largerText(isOn: isLarge)
                    if isLarge, hasButtons {
                        Spacer(minLength: Self.buttonsGap)
                        buttons()
                            .frame(height: Self.buttonsHeight)
                    }
                }
                // A line of text stays short enough to read across an iPad.
                .frame(maxWidth: isLarge ? 560 : .infinity, maxHeight: isLarge ? .infinity : nil, alignment: .topLeading)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            // As tall as its tallest side, so the column fills the cover's.
            .fixedSize(horizontal: false, vertical: isLarge)
            // The day a release is out or came out, in the corner level with the cover's
            // top, as the book page pins it.
            .overlay(alignment: .topTrailing) {
                if let leafDate {
                    ReleaseDateBadge(date: leafDate, onGlass: true)
                }
            }
            .foregroundStyle(Color.primary)
            .onGeometryChange(for: CGFloat.self, of: \.size.height) { topHeights[id] = $0 }
            if !isLarge, hasButtons {
                Spacer(minLength: Self.buttonsGap)
                buttons()
                    .frame(height: Self.buttonsHeight)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, Self.topPadding)
        .padding(.bottom, Self.dotsGap + Self.dotsHeight + Self.bottomPadding)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .modifier(PinnedWhilePulled(pull: pull))
    }
}

/// The carousel's pages, and the one the reader stands on.
struct HeroLine: Equatable {
    var pages: [HomeHeroItem.ID] = []
    /// None before the reader has moved.
    var shown: HomeHeroItem.ID?

    /// Whether the reader stays on a page whose place changed: others left or
    /// came in before it. Not when they are taken to another page, as one that
    /// is hidden does: that slides.
    func shifts(from old: HeroLine) -> Bool {
        guard let shown, shown == old.shown,
              let before = old.pages.firstIndex(of: shown), let after = pages.firstIndex(of: shown)
        else { return false }
        return before != after
    }
}

/// How far the page is pulled past its top. Held in a class, and read only by
/// the backdrops that grow with it: on the page's own state, every frame of a
/// bounce rebuilt the whole home, some 45 ms each on an iPhone 15 Pro.
@MainActor
@Observable
final class HeroPull {
    var distance: CGFloat = 0
}

/// Grows a backdrop of `height` from its foot by as much as the page is pulled.
private struct PullGrowth: ViewModifier {
    let pull: HeroPull
    let height: CGFloat

    func body(content: Content) -> some View {
        content.scaleEffect(1 + pull.distance / height, anchor: .bottom)
    }
}

/// Puts the page shown back in place when the carousel changes width: a
/// rotation, the sidebar, a window resized. A tab coming back after a rotation
/// goes through two widths in one pass, and the pager settles on the first
/// alone: it would stand between two pages. Likewise when pages leave or come in
/// before it, the selection once made: the pager keeps its offset, and would
/// show one of its neighbours.
private struct PageHeld: ViewModifier {
    let shown: HomeHeroItem.ID?
    let pagesPassed: Int

    func body(content: Content) -> some View {
        ScrollViewReader { pages in
            content.onGeometryChange(for: CGFloat.self) { $0.size.width } action: { _ in
                if let shown { pages.scrollTo(shown, anchor: .leading) }
            }
            .onChange(of: pagesPassed) {
                if let shown { pages.scrollTo(shown, anchor: .leading) }
            }
        }
    }
}

/// Holds what heads the page where it stands while the page is pulled: the
/// rows part from the hero, whose backdrop stretches into the gap, as the TV
/// app's does.
struct PinnedWhilePulled: ViewModifier {
    let pull: HeroPull
    var isOn = true

    func body(content: Content) -> some View {
        content.offset(y: isOn ? -pull.distance : 0)
    }
}

/// A page's width, open above and below: the backdrop it clips still runs
/// up under the bars.
private struct PageColumn: Shape {
    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.minX, y: rect.minY - 10_000, width: rect.width, height: rect.height + 20_000))
    }
}

/// The month's covers gone through, in the cover's room: three glass covers
/// fanned out as the empty shelf draws its stack, a check on the front one —
/// or a star, when the month waits on a rating, or what a prompt sets up, or
/// the spinner while the month's books are being chosen.
private struct DoneStack: View {
    /// What the front cover carries.
    enum Mark {
        case symbol(String)
        /// A service's logo of the asset catalogue.
        case logo(String)
        /// The month's books being chosen.
        case waiting
    }

    var mark: Mark = .symbol("checkmark")

    init(symbol: String = "checkmark") { mark = .symbol(symbol) }
    init(mark: Mark) { self.mark = mark }

    var body: some View {
        ZStack {
            BlankCover().rotationEffect(.degrees(-7)).offset(x: -14, y: 4)
            BlankCover().rotationEffect(.degrees(6)).offset(x: 14, y: 6)
            BlankCover()
                .overlay {
                    Group {
                        switch mark {
                        case let .symbol(name):
                            Image(systemName: name)
                                .font(.system(size: 40, weight: .semibold))
                        case let .logo(name):
                            Image(name)
                                .resizable()
                                .scaledToFit()
                                .frame(width: 60, height: 60)
                        case .waiting:
                            VapourSpinner()
                        }
                    }
                    .foregroundStyle(Color.primary.opacity(0.92))
                }
                .shadow(color: .black.opacity(0.45), radius: 18, y: 12)
        }
        .frame(width: 150, height: 206)
        .accessibilityHidden(true)
    }
}

#Preview {
    ScrollView {
        HomeHeroCarousel(
            items: MonthlyDiscoveries.preview.suggestions.map(HomeHeroItem.discovery),
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices()
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("Selection on its way") {
    ScrollView {
        HomeHeroCarousel(
            items: [.arriving("2027-01")],
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices(),
            bookCount: 312,
            backdropCover: Book.preview.coverURL
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("iPad", traits: .fixedLayout(width: 820, height: 600)) {
    ScrollView {
        HomeHeroCarousel(
            items: MonthlyDiscoveries.preview.suggestions.map(HomeHeroItem.discovery),
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices(),
            isLarge: true,
            backdropDrop: 200
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

/// What a prompt is about, its network's logo before it.
private struct PromptBadge: View {
    let title: String
    var logo: String?

    var body: some View {
        HStack(spacing: 5) {
            if let logo {
                Image(logo)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 12, height: 12)
                    .accessibilityHidden(true)
            }
            Text(title)
        }
    }
}

private extension HomePrompt {
    /// Nil for the capture, whose page plays its film there.
    var mark: DoneStack.Mark? {
        switch self {
        case .audible: .logo(ImportSource.audible.logo)
        case .kindle: .logo(ImportSource.kindle.logo)
        case .friends: .symbol("person.badge.plus")
        case .screenshot: nil
        }
    }

    var badgeLogo: String? { self == .screenshot ? "tiktok-logo" : nil }

    var badge: String {
        switch self {
        case .audible: "Audible"
        case .kindle: "Kindle"
        case .friends: String(localized: "Amis")
        case .screenshot: "TikTok, Instagram…"
        }
    }

    var title: String {
        switch self {
        case .audible: String(localized: "Vos livres audio, ici")
        case .kindle: String(localized: "Votre Kindle, rangé")
        case .friends: String(localized: "Lisez avec vos amis")
        case .screenshot: String(localized: "Un livre vu sur TikTok\u{00A0}?")
        }
    }

    /// Nil for the capture, whose sentence follows its film.
    var pitch: String? {
        switch self {
        case .audible:
            String(localized: "Connectez Audible : vos écoutes rejoignent la bibliothèque avec leur série et l'avancement, sans rien scanner.")
        case .kindle:
            String(localized: "Connectez Kindle : vos ebooks arrivent avec couverture et série, et ceux que vous avez finis sont marqués lus.")
        case .friends:
            String(localized: "Invitez un ami : voyez ce qu'il lit et ses coups de cœur, et piochez dans sa bibliothèque.")
        case .screenshot: nil
        }
    }

    var action: String {
        switch self {
        case .audible: String(localized: "Connecter Audible")
        case .kindle: String(localized: "Connecter Kindle")
        case .friends: String(localized: "Inviter")
        case .screenshot: String(localized: "Choisir une capture")
        }
    }
}

#Preview("Prompts") {
    ScrollView {
        HomeHeroCarousel(
            items: HomePrompt.allCases.map(HomeHeroItem.prompt),
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices(),
            backdropCover: Book.preview.coverURL
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("Recommendation") {
    ScrollView {
        HomeHeroCarousel(
            items: [.recommendation(.preview)] + MonthlyDiscoveries.preview.suggestions.map(HomeHeroItem.discovery),
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices()
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("Few books") {
    ScrollView {
        HomeHeroCarousel(
            items: [.fewBooks(.preview)],
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices(),
            backdropCover: Book.preview.coverURL
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("Needs ratings") {
    ScrollView {
        HomeHeroCarousel(
            items: [.needsRatings("2026-10")],
            onOpenRelease: { _ in },
            onOpen: { _ in },
            onChoice: { _, _ in true },
            choices: DiscoveryChoices(),
            backdropCover: Book.preview.coverURL
        )
        Color.clear.frame(height: 600)
    }
    .background(Color(.systemGroupedBackground))
}

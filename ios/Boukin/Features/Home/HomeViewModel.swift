import Foundation
import SwiftUI

@MainActor
@Observable
final class HomeViewModel {
    /// - Parameter caching: off in tests, which must neither read nor leave
    ///   a snapshot on disk.
    init(
        client: HomeClient, caching: Bool = true, seenStore: SeenReleases = SeenReleases(),
        captureInvite: CaptureInvite = CaptureInvite(), widgetOwner: String? = nil,
        searchShownAfter: Duration = .seconds(1)
    ) {
        self.client = client
        self.searchShownAfter = searchShownAfter
        self.caching = caching
        self.widgetOwner = widgetOwner
        self.seenStore = seenStore
        seenReleases = seenStore.all
        self.captureInvite = captureInvite
        capturePlace = captureInvite.place
        if caching {
            cache = SnapshotCache("dashboard", version: 5)
            releasesCache = SnapshotCache("dashboard-releases", version: 3)
            discoveriesCache = SnapshotCache("dashboard-discoveries", version: 4)
        } else {
            (cache, releasesCache, discoveriesCache) = (nil, nil, nil)
        }
        dashboard = cache?.read()
        releases = releasesCache?.read() ?? []
        discoveries = discoveriesCache?.read()
        if caching, captureInvite.isAsked { prompts = [.screenshot] }
        if caching { StatisticsViewModel.warm() }
    }

    private let widgetOwner: String?
    private var dashboardAt = Date.distantPast

    private func publishWidgets() {
        guard let widgetOwner, let dashboard else { return }
        WidgetPublisher.refresh(dashboard, dashboardAt: dashboardAt, releases: releases, discoveries: discoveries, owner: widgetOwner)
    }

    private let client: HomeClient
    private let caching: Bool
    private let seenStore: SeenReleases
    private let captureInvite: CaptureInvite
    /// Settled at launch, so the page never moves under the reader.
    private let capturePlace: CaptureInvitePlace
    @ObservationIgnored private var captureOpeningCounted = false

    /// The statistics page's reads, made the first time it opens rather than
    /// at launch: their snapshots are read then, on the page's first frame,
    /// and kept in memory for the next opening.
    @ObservationIgnored private var madeStatistics: StatisticsViewModel?
    var statistics: StatisticsViewModel {
        if let madeStatistics { return madeStatistics }
        let made = StatisticsViewModel(client: client, caching: caching)
        madeStatistics = made
        return made
    }

    /// The releases the reader marked seen from the carousel, kept on the
    /// device.
    private var seenReleases: Set<HomeRelease.ID>
    /// The ones marked seen since the page opened: kept on screen, their eye
    /// filled, until the reader leaves the page.
    private var heldReleases: Set<HomeRelease.ID> = []

    /// What the carousel leaves out: the releases seen, but those just marked
    /// while the page is open.
    var hiddenReleases: Set<HomeRelease.ID> { seenReleases.subtracting(heldReleases) }

    private(set) var dashboard: Dashboard?
    /// What the hero asks the reader to set up, as the server last said.
    private(set) var prompts: [HomePrompt] = []
    /// The prompts turned down since the page opened: kept on screen, their
    /// eye filled, until the reader leaves the page.
    private var heldPrompts: Set<HomePrompt> = []
    /// The prompts turned down here, until the server's next answer says so.
    private var dismissedPrompts: Set<HomePrompt> = []

    /// The one prompt the hero shows, after its other pages: the first the
    /// reader has not turned down, or the one just turned down while the
    /// page is open. Never before the first book: the empty shelf offers the
    /// same in its own rows.
    var shownPrompt: HomePrompt? {
        guard dashboard?.libraryIsEmpty == false else { return nil }
        return prompts.first { $0 != .screenshot && isShown($0) }
    }

    /// Where the hero shows what a shared capture brings: a page of its own,
    /// beside the prompt. Nil once the reader shared one or turned it down.
    var shownCaptureInvite: CaptureInvitePlace? {
        guard dashboard?.libraryIsEmpty == false, prompts.contains(.screenshot), isShown(.screenshot) else { return nil }
        return capturePlace
    }

    /// The hero drew that page: one opening more, once a launch.
    func countCaptureOpening() {
        guard !captureOpeningCounted else { return }
        captureOpeningCounted = true
        captureInvite.countOpening()
    }

    private func isShown(_ prompt: HomePrompt) -> Bool {
        !dismissedPrompts.contains(prompt) || heldPrompts.contains(prompt)
    }
    /// What is new in the sagas followed, read or heard: the volumes just out,
    /// the oldest first, then what is announced, the soonest first — the next
    /// volume of each saga, both formats together, and the recordings the
    /// reader awaits once they have a date.
    private(set) var releases: [HomeRelease] = []
    /// The books friends recommended that lead the hero, the latest first.
    private(set) var recommendations: [ReceivedRecommendation] = []
    /// The recommendations and the releases the reader took something of from
    /// the hero: the server drops them, but they stay on screen until
    /// the reader leaves the page.
    private var takenRecommendations: [ReceivedRecommendation] = []
    private var takenReleases: [HomeRelease] = []
    /// The wishlist's latest books, the rail under the pile.
    private(set) var wishes = LatestWishes()
    /// The editions the reader awaits, out or not: the releases draw them,
    /// and the wishlist's rail sets them among the wishes.
    private(set) var awaited: [AwaitedEdition] = []
    /// What the hero's "+ Ajouter" made of each recommendation, with the id
    /// of what it made — the book, the wish, the edition awaited — which its
    /// capsule takes back.
    private var recommendationTakes: [ReceivedRecommendation.ID: (RecommendationTake, String)] = [:]
    /// The month's discoveries, drawn as covers alone.
    private(set) var discoveries: MonthlyDiscoveries?
    /// The popular books of the reader's genres, which follow the discoveries
    /// on the hero, those the reader just took kept in place.
    private(set) var popular: [AcclaimedBook] = []
    /// The popular books the reader acted on from the hero: they stay on
    /// screen until the reader leaves the page.
    private var heldPopular: [AcclaimedBook] = []
    /// The month's selection is being made at the home's request: the first
    /// look of a month waits for the model, about a minute.
    private var isLookingUpDiscoveries = false

    /// Whether the month's selection is on its way, asked for here or
    /// elsewhere: a page of the hero says so, where it will stand.
    private(set) var isSearchingDiscoveries = false
    /// How long a look goes unanswered before it is taken for a selection
    /// being made: a server with none to make answers sooner, and the page
    /// would only flash.
    private let searchShownAfter: Duration

    /// How often a look that found the selection being made asks again, and
    /// for how long at most: a generation runs about a minute and a half.
    private static let searchPoll: Duration = .seconds(5)
    private static let searchPolls = 40
    /// The discoveries the reader just took from the carousel's "+": the
    /// server drops them from the month's line, but they stay on screen, their
    /// check showing, until the reader leaves the page.
    private var taken: [Suggestion] = []
    private(set) var isLoading = false
    private(set) var errorMessage: String?

    /// The server has answered at least once, so what is on screen is no
    /// longer the snapshot.
    private var loaded = false
    /// The server has told the month's discoveries at least once. Until then
    /// the selection is not known to be missing — a snapshot on disk may be
    /// last month's — so none is asked for: the dashboard often arrives
    /// before the discoveries are read.
    private var discoveriesRead = false

    /// The last dashboard on disk. Bump the version whenever `Dashboard`
    /// changes shape.
    private let cache: SnapshotCache<Dashboard>?
    private let releasesCache: SnapshotCache<[HomeRelease]>?
    private let discoveriesCache: SnapshotCache<MonthlyDiscoveries>?

    /// How many releases the dashboard lines up; the rest are Découvrir's.
    private static let releasesShown = 10

    /// The load on its way, which a second ask waits on.
    private var loading: Task<Void, Never>?
    /// Something asked for the page again while a load was on its way: a pull,
    /// or a write that load may have left before. It runs once more before
    /// anyone waiting is answered.
    private var reloadAsked = false

    /// Asked again while a load is on its way — back from the background,
    /// where a fresh token, a new connection and figures rebuilt after the
    /// nightly sync take a few seconds — a pull holds its spinner until the
    /// page is up to date, rather than returning at once over the figures
    /// still on screen.
    func load() async {
        if let loading {
            reloadAsked = true
            await loading.value
            return
        }
        isLoading = true
        let task = Task {
            repeat {
                reloadAsked = false
                await refresh()
            } while reloadAsked
            // Cleared here, in one go with the last check: whoever waits on the
            // task may resume before the one that started it.
            loading = nil
            isLoading = false
        }
        loading = task
        await task.value
    }

    private func refresh() async {
        errorMessage = nil
        // Side by side with the figures, and never in their way: a section
        // that could not be brought up to date keeps what it last showed.
        let client = client
        async let releases = Self.fetchReleaseSources(client)
        async let recommended = try? client.recommendations()
        async let wished = try? client.latestWishes()
        do {
            let started = Date.now
            let fetched = try await fetchTop()
            dashboardAt = started
            // Over figures already on screen, the cards change in place rather
            // than the whole page redrawing at once.
            withAnimation(dashboard == nil ? nil : .smooth) { dashboard = fetched }
            loaded = true
            if let cache { Task.detached { cache.write(fetched) } }
            // The shelf is known: a month without its selection gets one made.
            Task { await lookUpDiscoveriesIfDue() }
        } catch {
            keep(releases: await releases)
            guard !isCancellation(error) else { return }
            // The last dashboard stays on screen and says nothing: blanking good
            // figures because a refresh failed reads as data loss, and a pull
            // tries again.
            errorMessage = reportError(error)
            return
        }
        keep(releases: await releases, publish: false)
        if let fetched = await recommended {
            withAnimation(.smooth) { recommendations = fetched.keeping(takenRecommendations, asIn: recommendations) }
        }
        keep(wishes: await wished)
        publishWidgets()
    }

    /// A choice from a friend's recommendation's "+ Ajouter", in the hero,
    /// or nil to take the last one back. Answers whether the server took it.
    func take(_ recommendation: ReceivedRecommendation, _ choice: RecommendationTake?) async -> Bool {
        let friendId = recommendation.friendId, bookId = recommendation.bookId
        if !takenRecommendations.contains(where: { $0.id == recommendation.id }) {
            takenRecommendations.append(recommendation)
        }
        do {
            switch choice {
            case let .add(status, format, hidden):
                let id = try await client.addRecommended(friendId, bookId, status, format, hidden)
                recommendationTakes[recommendation.id] = (.add(status, format, hidden: hidden), id)
            case let .wish(format):
                recommendationTakes[recommendation.id] = (.wish(format), try await client.wishRecommended(friendId, bookId, format))
            case let .awaitEdition(format):
                let id = try await client.awaitRecommended(friendId, bookId, format)
                recommendationTakes[recommendation.id] = (.awaitEdition(format), id)
            case let .known(known):
                let key = try await client.tellKnown(KnownStory(recommendation), known)
                recommendationTakes[recommendation.id] = (.known(known), key)
            case nil:
                guard let made = recommendationTakes[recommendation.id] else { return true }
                switch made.0 {
                case .add: try await client.deleteBook(made.1)
                case .wish: try await client.removeWish(made.1)
                case .awaitEdition: try await client.stopAwaiting(made.1)
                case .known: try await client.forgetKnown(made.1)
                }
                recommendationTakes[recommendation.id] = nil
            }
            return true
        } catch {
            actionError = reportError(error)
            leadAgain(recommendation)
            return false
        }
    }

    /// What the hero's "+ Ajouter" made of each release, with the id of what
    /// it made, which its capsule takes back.
    private var releaseTakes: [HomeRelease.ID: (RecommendationTake, String)] = [:]

    /// A choice from a release's "+ Ajouter", or nil when its capsule takes
    /// the last one back: what was made here, or the edition awaited before.
    /// Says whether the server took it; the button changes only then.
    func take(_ release: HomeRelease, _ choice: RecommendationTake?) async -> Bool {
        if !takenReleases.contains(where: { $0.id == release.id }) { takenReleases.append(release) }
        do {
            switch choice {
            case let .add(status, format, hidden):
                guard let draft = release.draft else { return false }
                let id = try await client.addBook(draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden))
                releaseTakes[release.id] = (.add(status, format, hidden: hidden), id)
            case let .wish(format):
                guard let draft = release.draft else { return false }
                releaseTakes[release.id] = (.wish(format), try await client.wish(draft.wished(as: format)))
            case let .awaitEdition(format):
                guard let draft = release.draft else { return false }
                releaseTakes[release.id] = (.awaitEdition(format), try await client.awaitEdition(draft, format))
            case let .known(known):
                guard let story = release.story else { return false }
                releaseTakes[release.id] = (.known(known), try await client.tellKnown(story, known))
            case nil:
                if let made = releaseTakes[release.id] {
                    switch made.0 {
                    case .add: try await client.deleteBook(made.1)
                    case .wish: try await client.removeWish(made.1)
                    case .awaitEdition: try await client.stopAwaiting(made.1)
                    case .known: try await client.forgetKnown(made.1)
                    }
                    releaseTakes[release.id] = nil
                } else if case let .awaited(edition) = release {
                    try await client.stopAwaiting(edition.id)
                }
                // Taken back after the page had left: put forward again.
                unsee(release)
            }
            // The reader left the page before the server answered.
            if choice != nil, !takenReleases.contains(where: { $0.id == release.id }) { seeForGood(release) }
            return true
        } catch {
            actionError = reportError(error)
            // Refused after the page had left: it is put forward again.
            if choice != nil { withAnimation(.smooth) { unsee(release) } }
            return false
        }
    }

    /// The recommendations turned down since the page was reached: leaving it
    /// takes them off the line.
    private var dismissedRecommendations: Set<ReceivedRecommendation.ID> = []

    /// The hero's eye on a friend's recommendation: it stays on the page,
    /// black and white, until its time to be taken back is up. Answers
    /// whether the server took it: refused, the page stays.
    func dismiss(_ recommendation: ReceivedRecommendation, dismissed: Bool) async -> Bool {
        do {
            try await client.dismissRecommendation(recommendation.id, dismissed)
            if dismissed {
                dismissedRecommendations.insert(recommendation.id)
            } else {
                dismissedRecommendations.remove(recommendation.id)
            }
            return true
        } catch {
            actionError = reportError(error)
            if dismissed { leadAgain(recommendation) }
            return false
        }
    }

    /// Refused after the page had left: it leads again.
    private func leadAgain(_ recommendation: ReceivedRecommendation) {
        guard !recommendations.contains(where: { $0.id == recommendation.id }) else { return }
        withAnimation(.smooth) { recommendations.insert(recommendation, at: 0) }
    }

    /// The dashboard, with the month's discoveries as they stand in the same
    /// request: the server reads the library once for both. Should a field
    /// come back in error, each is asked alone, as they were before: the
    /// discoveries apart, never in the figures' way.
    private func fetchTop() async throws -> Dashboard {
        if let opening = client.opening {
            do {
                let top = try await opening()
                discoveriesRead = true
                show(top.discoveries, publish: false)
                show(popular: top.popular)
                withAnimation(.smooth) { prompts = top.prompts }
                // What the next launch draws before the server answers.
                captureInvite.ask(prompts.contains(.screenshot) && !dismissedPrompts.contains(.screenshot))
                return top.dashboard
            } catch where GraphQLHelpers.answeredWithErrors(error) {
                // Asked again section by section below.
            }
        }
        Task { await loadDiscoveries() }
        Task { await loadPopular() }
        return try await client.dashboard()
    }

    /// Release sources that came back redraw the releases and the editions
    /// awaited of the wishlist's rail; a failure keeps both on screen.
    private func keep(releases sources: HomeReleaseSources?, publish: Bool = true) {
        guard let sources else { return }
        if sources.awaited != awaited { withAnimation(.smooth) { awaited = sources.awaited } }
        keep(releases: Self.releases(of: sources), publish: publish)
    }

    /// The releases replace the ones on screen and are kept for the next
    /// launch.
    private func keep(releases: [HomeRelease], publish: Bool) {
        withAnimation(.smooth) { self.releases = releases.keeping(takenReleases, asIn: self.releases) }
        if publish { publishWidgets() }
        if let cache = releasesCache { Task.detached { cache.write(releases) } }
    }

    /// The popular books alone, kept as they were when they could not be read.
    func loadPopular() async {
        guard let found = try? await client.popular() else { return }
        show(popular: found)
    }

    /// The line the server sent, with the books acted on since the page
    /// opened kept where they stood.
    private func show(popular found: [AcclaimedBook]) {
        withAnimation(.smooth) { popular = found.keeping(heldPopular, asIn: popular) }
    }

    /// The discoveries alone: read in the printed format, as Découvrir draws
    /// its line by default. Kept as they were when they could not be read.
    /// A month found without its selection gets one made, once the shelf is
    /// known to hold books.
    func loadDiscoveries() async {
        guard let found = try? await client.discoveries() else { return }
        discoveriesRead = true
        show(found)
        await lookUpDiscoveriesIfDue()
    }

    /// Asks for the month's selection to be made, and again every few seconds
    /// while it is, when the shelf has books and the month has none: a reader
    /// who imported a library, or a month that just began. The server makes
    /// one selection a month per reader, never twice a day, whoever asks, so
    /// the home's look costs the model nothing Découvrir's would not have.
    func lookUpDiscoveriesIfDue() async {
        guard !isLookingUpDiscoveries, discoveriesRead, let dashboard, !dashboard.libraryIsEmpty,
            Self.selectionIsDue(discoveries)
        else { return }
        isLookingUpDiscoveries = true
        let isSearching = discoveries?.month == MonthlyDiscoveries.month(of: .now) && discoveries?.status == .searching
        let wait = Task {
            if !isSearching { try await Task.sleep(for: searchShownAfter) }
            // Answered just as the wait ended: nothing would take the page away.
            try Task.checkCancellation()
            withAnimation(.smooth) { isSearchingDiscoveries = true }
        }
        defer {
            wait.cancel()
            isLookingUpDiscoveries = false
            withAnimation(.smooth) { isSearchingDiscoveries = false }
        }
        // A request given up on while the server still makes the selection
        // — a slow generation outlasting the app's wait — is asked again a
        // few times before it is left to the next look.
        var failures = 0
        for _ in 0..<Self.searchPolls {
            do {
                let found = try await client.lookUpDiscoveries()
                show(found)
                guard found.status == .searching else { return }
            } catch {
                guard !isCancellation(error) else { return }
                failures += 1
                guard failures < 3 else { return }
            }
            do { try await Task.sleep(for: Self.searchPoll) } catch { return }
        }
    }

    /// Whether the month's selection is still to be made or on its way: none
    /// for this month, or one being made elsewhere, which is waited on too.
    /// Not while the shelf is too small or unrated: the server would refuse.
    static func selectionIsDue(_ discoveries: MonthlyDiscoveries?, now: Date = .now) -> Bool {
        guard let discoveries, discoveries.month == MonthlyDiscoveries.month(of: now) else { return true }
        return discoveries.status != .ready && discoveries.booksNeeded == 0 && !discoveries.needsRatings
    }

    private func show(_ found: MonthlyDiscoveries, publish: Bool = true) {
        withAnimation(.smooth) { discoveries = keepingTaken(found) }
        if publish { publishWidgets() }
        if let cache = discoveriesCache { Task.detached { cache.write(found) } }
    }

    /// A discovery taken from the carousel: kept where it stands through the
    /// reloads its own write sets off.
    func hold(_ suggestion: Suggestion) {
        guard !taken.contains(where: { $0.id == suggestion.id }) else { return }
        taken.append(suggestion)
    }

    /// The reader left the page: the books they took and the releases they saw
    /// leave the line, out of sight, before they come back.
    func releaseTaken() async {
        heldReleases = []
        heldPrompts = []
        recommendations.removeAll {
            dismissedRecommendations.contains($0.id) || recommendationTakes[$0.id] != nil
        }
        dismissedRecommendations = []
        takenRecommendations = []
        if !takenReleases.isEmpty {
            for release in takenReleases where releaseTakes[release.id] != nil { seeForGood(release) }
            takenReleases = []
            Task { await reloadReleases() }
        }
        if !heldPopular.isEmpty {
            heldPopular = []
            Task { await loadPopular() }
        }
        guard !taken.isEmpty else { return }
        taken = []
        await loadDiscoveries()
    }

    /// A hero page whose book was turned down and not taken back in time, or
    /// decided on its own page: it leaves the line at once, the others held
    /// where they stand. The choice itself went out on the tap.
    /// The carousel animates it.
    func hideFromHero(_ item: HomeHeroItem) {
        switch item {
        case let .release(release):
            takenReleases.removeAll { $0.id == release.id }
            // Taken, it is seen too: the server may go on telling a release
            // the reader wished for.
            seeForGood(release)
        case let .prompt(prompt): heldPrompts.remove(prompt)
        case let .recommendation(recommendation):
            takenRecommendations.removeAll { $0.id == recommendation.id }
            recommendations.removeAll { $0.id == recommendation.id }
        case let .popular(book):
            heldPopular.removeAll { $0.id == book.id }
            popular.removeAll { $0.id == book.id }
        case let .discovery(suggestion):
            taken.removeAll { $0.id == suggestion.id }
            guard let shown = discoveries else { return }
            discoveries = MonthlyDiscoveries(
                month: shown.month,
                status: shown.status,
                suggestions: shown.suggestions.filter { $0.id != suggestion.id },
                needsRatings: shown.needsRatings,
                booksNeeded: shown.booksNeeded,
                booksRequired: shown.booksRequired
            )
        // No eye on these.
        case .needsRatings, .fewBooks, .arriving: break
        }
    }

    /// A release marked seen from the carousel's eye: kept on the device, and
    /// on screen until its time to be taken back is up or the reader leaves the
    /// page.
    func see(_ release: HomeRelease) {
        heldReleases.insert(release.id)
        seenReleases.insert(release.id)
        seenStore.see(release.id)
    }

    /// Seen, and out of the line at once.
    private func seeForGood(_ release: HomeRelease) {
        see(release)
        heldReleases.remove(release.id)
    }

    /// A prompt turned down from the hero's closed eye: kept on the account,
    /// and on screen until its time to be taken back is up or the reader leaves
    /// the page.
    /// The eye pressed again, it is asked again. Answers whether the server
    /// took it, which keeps the answer for every device: refused, the prompt
    /// goes back as it stood.
    func dismiss(_ prompt: HomePrompt, dismissed: Bool) async -> Bool {
        heldPrompts.insert(prompt)
        setDismissed(prompt, dismissed)
        do {
            try await client.dismissPrompt(prompt, dismissed)
            return true
        } catch {
            setDismissed(prompt, !dismissed)
            return false
        }
    }

    private func setDismissed(_ prompt: HomePrompt, _ dismissed: Bool) {
        if dismissed { dismissedPrompts.insert(prompt) } else { dismissedPrompts.remove(prompt) }
        if prompt == .screenshot { captureInvite.ask(!dismissed) }
    }

    /// The eye pressed again: the release is put forward again.
    func unsee(_ release: HomeRelease) {
        seenReleases.remove(release.id)
        seenStore.unsee(release.id)
    }

    /// The line the server sent, with the discoveries taken since the page
    /// opened put back where they stood.
    private func keepingTaken(_ found: MonthlyDiscoveries) -> MonthlyDiscoveries {
        guard !taken.isEmpty, let shown = discoveries?.suggestions else { return found }
        return MonthlyDiscoveries(
            month: found.month, status: found.status, suggestions: found.suggestions.keeping(taken, asIn: shown),
            needsRatings: found.needsRatings, booksNeeded: found.booksNeeded, booksRequired: found.booksRequired
        )
    }

    /// The wishes alone, when one was made or dropped: the figures around
    /// them have not moved.
    func reloadWishes() async {
        keep(wishes: try? await client.latestWishes())
    }

    /// Wishes that came back replace the rail; a failure keeps the one on
    /// screen.
    private func keep(wishes fetched: LatestWishes?) {
        guard let fetched, fetched != wishes else { return }
        withAnimation(.smooth) { wishes = fetched }
    }

    /// The releases alone, when an edition was awaited or given up: the
    /// figures around them have not moved.
    func reloadReleases() async {
        keep(releases: await Self.fetchReleaseSources(client))
    }

    /// Découvrir's rows in both formats and the editions the reader awaits: the
    /// volumes and the editions awaited out in the last month, the oldest
    /// first, then the volumes and the editions awaited still to come, the
    /// soonest first. An edition awaited moves from one to the other the day
    /// it comes out, rather than leaving the card.
    private static func releases(of sources: HomeReleaseSources) -> [HomeRelease] {
        let rows = sources.books.rows + sources.audiobooks.rows
        let awaited = sources.awaited
        let recentVolumes = rows
            .flatMap { saga in saga.recent.map { DiscoveryVolume(saga: saga, volume: $0) } }
            .map(HomeRelease.volume)
        // Découvrir's window for a volume just out, applied to the editions
        // awaited: only a day known to the day says when it came out.
        let since = recentSince()
        let recentAwaited = awaited
            .filter { edition in
                guard edition.state == .available, let date = edition.date, date.count == 10 else { return false }
                return date >= since
            }
            .map(HomeRelease.awaited)
        let recent = (recentVolumes + recentAwaited)
            .sorted { ($0.date ?? "", $1.name) > ($1.date ?? "", $0.name) }
        let nextVolumes = rows.compactMap { row -> HomeRelease? in
            guard let next = row.releases.next else { return nil }
            return .volume(DiscoveryVolume(saga: row, volume: next))
        }
        let awaitedComing = awaited
            .filter { $0.state == .announced }
            .map(HomeRelease.awaited)
        // Today counts too: the server tells days in UTC, so for the first
        // hours of the reader's day it still says announced what is out.
        let today = Date.now.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
        let upcoming = (nextVolumes + awaitedComing)
            .compactMap { release -> (HomeRelease, String)? in
                guard let date = release.date, date == today || ReleaseDateText.isUpcoming(date)
                else { return nil }
                return (release, ReleaseDateText.lastDay(date))
            }
            .sorted { $0.1 != $1.1 ? $0.1 < $1.1 : $0.0.name.localizedStandardCompare($1.0.name) == .orderedAscending }
            .map(\.0)
        // Keep upcoming dates available even after a busy month of releases.
        let dated = Array(recent.prefix(releasesShown)) + upcoming.prefix(releasesShown)
        return Self.withFavouriteAuthorsNews(dated, announced: sources.announced, today: today)
    }

    /// The favourite authors' news the rows and the editions awaited leave
    /// out — a work their own watch found, an edition awaited still undated —
    /// slotted among the dated by their day, the undated after everything,
    /// however many: what Actualités' "Auteurs préférés" holds is on the home
    /// too. A work out since `since` joins the ones out by its day: the
    /// morning alert told it, and its tap opens the home. So does a hearted
    /// narrator's recording out since `since`. Their followed
    /// sagas' volumes and the dated editions are already there.
    static func withFavouriteAuthorsNews(
        _ releases: [HomeRelease], announced: [UpcomingRelease], today: String,
        since: String = recentSince()
    ) -> [HomeRelease] {
        let isComing = { (date: String) in date == today || ReleaseDateText.isUpcoming(date) }
        // A recording the rows or the editions awaited already list stays
        // theirs, and one told twice — by its author and its narrator, or by
        // two narrators, all hearted — is shown once.
        var recordings = Set(releases.compactMap(\.recordingTitle))
        let news = announced.filter { release in
            if release.source == .narrator {
                // A narrator's recording out since `since`, to the day: the
                // morning alert told it. What is to come stays Actualités'.
                guard let date = release.date, date.count == 10, let title = release.title,
                      date >= since, date <= today else { return false }
                return recordings.insert(title.titleKey).inserted
            }
            guard release.isFavoriteAuthor else { return false }
            switch release.source {
            case .author: break
            case .awaited: guard release.date == nil else { return false }
            case .saga, .narrator: return false
            }
            if let date = release.date, !isComing(date), date.count != 10 || date < since { return false }
            guard release.source == .author, release.format == .audiobook, let title = release.title
            else { return true }
            return recordings.insert(title.titleKey).inserted
        }
        let dated = news.filter { $0.date != nil }.map(HomeRelease.announced)
        let undated = news.filter { $0.date == nil }.map(HomeRelease.announced)
        // One line of days, as the rail reads: the ones out, oldest first, up
        // to today, then what is to come, soonest first. An announcement takes
        // its place among them by its day.
        let all = releases + dated
        let out = all
            .filter { release in release.date.map { !isComing($0) } ?? false }
            .sorted { left, right in
                let (l, r) = (left.date ?? "", right.date ?? "")
                return l != r ? l < r : left.name.localizedStandardCompare(right.name) == .orderedAscending
            }
        let coming = all.filter { release in !out.map(\.id).contains(release.id) }
            .sorted { left, right in
                let (l, r) = (ReleaseDateText.lastDay(left.date ?? "9999"), ReleaseDateText.lastDay(right.date ?? "9999"))
                return l != r ? l < r : left.name.localizedStandardCompare(right.name) == .orderedAscending
            }
        return out + coming + undated
    }

    /// The first day of the window a release out stays in, `YYYY-MM-DD`.
    static func recentSince(now: Date = .now) -> String {
        now.addingTimeInterval(-Double(recentDays) * 86_400).formatted(.iso8601.year().month().day())
    }

    /// The four sections in one request, which reads the library once for
    /// them. Should a field come back in error, they are asked one by one:
    /// nil when either format of the rows could not be read, the editions
    /// awaited left out when they could not.
    private static func fetchReleaseSources(_ client: HomeClient) async -> HomeReleaseSources? {
        if let releaseSources = client.releaseSources {
            do {
                return try await releaseSources()
            } catch {
                guard GraphQLHelpers.answeredWithErrors(error) else { return nil }
            }
        }
        async let books = try? client.discovery(.book)
        async let audiobooks = try? client.discovery(.audiobook)
        async let awaitedRecordings = try? client.awaited(.audiobook)
        async let awaitedTranslations = try? client.awaited(.book)
        guard let books = await books, let audiobooks = await audiobooks else { return nil }
        return HomeReleaseSources(
            books: books,
            audiobooks: audiobooks,
            awaited: (await awaitedRecordings ?? []) + (await awaitedTranslations ?? [])
        )
    }

    /// How long a volume or an edition awaited counts as just out, in days:
    /// Découvrir's own window for its "Nouvelles parutions".
    private static let recentDays = 30

    /// The tab appeared: a dashboard still showing last session's snapshot
    /// is brought up to date silently, one never loaded loads. A dashboard the
    /// server already answered asks nothing: every write posts the change
    /// notice this tab listens to.
    func loadOnAppear() async {
        guard !loaded, !isLoading else { return }
        await load()
    }

    /// What the reader decided about each discovery, shared by the hero and
    /// the page it opens.
    let discoveryChoices = DiscoveryChoices()

    /// The books said read from a discovery's buttons, by the discovery they
    /// came from: the check pressed again takes them off the shelf.
    private var booksRead: [Suggestion.ID: String] = [:]
    /// The wishes made from a discovery, which "Envies" on its page takes back.
    private var wishIds: [String: String] = [:]
    /// The books put on the pile from a discovery, and the editions awaited
    /// from one, which their capsule on its page takes back.
    private var booksAdded: [Suggestion.ID: String] = [:]
    private var awaitedIds: [Suggestion.ID: [ReleaseFormat: String]] = [:]
    /// The stories told known from a discovery, by the key that forgets them.
    private var knownKeys: [Suggestion.ID: String] = [:]

    /// A choice from a discovery's "+" or eye. The discovery stays on
    /// screen until the reader leaves the page. Says whether the server took
    /// it, and a failure in an alert: the buttons stay as they were.
    func choose(_ suggestion: Suggestion, _ choice: DiscoveryChoice) async -> Bool {
        hold(suggestion)
        do {
            switch choice {
            case let .add(format, hidden):
                booksAdded[suggestion.id] = try await client.addBook(suggestion.shelfDraft(status: .toRead).taken(as: format, .toRead, hidden: hidden))
            case let .await(format):
                awaitedIds[suggestion.id, default: [:]][format] = try await client.awaitEdition(suggestion.awaitedDraft, format)
            case let .alreadyRead(format, hidden):
                booksRead[suggestion.id] = try await client.addBook(suggestion.shelfDraft(status: .read).taken(as: format, .read, hidden: hidden))
            case let .wish(format):
                wishIds[suggestion.id] = try await client.wish(suggestion.shelfDraft(status: .toRead).wished(as: format))
            case .unwish:
                if let wishId = wishIds[suggestion.id] { try await client.removeWish(wishId) }
                wishIds[suggestion.id] = nil
            case .undoAlreadyRead:
                if let book = booksRead[suggestion.id] { try await client.deleteBook(book) }
                booksRead[suggestion.id] = nil
            case .undoAdd:
                if let book = booksAdded[suggestion.id] { try await client.deleteBook(book) }
                booksAdded[suggestion.id] = nil
            case let .unawait(format):
                // Awaited here, or already when the page opened.
                let id = awaitedIds[suggestion.id]?[format]
                    ?? (suggestion.format == format ? suggestion.awaitedEditionId : nil)
                if let id { try await client.stopAwaiting(id) }
                awaitedIds[suggestion.id]?[format] = nil
            case let .known(known):
                let story = KnownStory(suggestion.cover, originalTitle: suggestion.originalTitle)
                knownKeys[suggestion.id] = try await client.tellKnown(story, known)
            case .undoKnown:
                if let key = knownKeys[suggestion.id] { try await client.forgetKnown(key) }
                knownKeys[suggestion.id] = nil
            // Black and white on the hero, held there until the reader leaves
            // the page, when it leaves the line (`releaseTaken`).
            case .notInterested:
                try await client.dismissSuggestion(suggestion.id, .notInterested)
            case .reconsider:
                try await client.reconsiderSuggestion(suggestion.id)
            }
            return true
        } catch {
            actionError = reportError(error)
            // Refused after the page had left: it is asked again.
            if !(discoveries?.suggestions.contains { $0.id == suggestion.id } ?? false) {
                Task { await loadDiscoveries() }
            }
            return false
        }
    }

    /// The books put on the shelf or wished from a popular book's buttons, and
    /// the stories told known there, which its capsule takes back.
    private var popularBooks: [AcclaimedBook.ID: String] = [:]
    private var popularWishes: [AcclaimedBook.ID: String] = [:]
    private var popularKnown: [AcclaimedBook.ID: String] = [:]

    /// A choice from a popular book's "+" or eye, as a discovery's: the book
    /// stays on screen until the reader leaves the page.
    func choose(_ book: AcclaimedBook, _ choice: DiscoveryChoice) async -> Bool {
        if !heldPopular.contains(where: { $0.id == book.id }) { heldPopular.append(book) }
        do {
            switch choice {
            case let .add(format, hidden):
                popularBooks[book.id] = try await client.addBook(book.draft.taken(as: format, .toRead, hidden: hidden))
            case let .alreadyRead(format, hidden):
                popularBooks[book.id] = try await client.addBook(book.draft.taken(as: format, .read, hidden: hidden))
            case let .wish(format):
                popularWishes[book.id] = try await client.wish(book.draft.wished(as: format))
            case .unwish:
                if let wishId = popularWishes[book.id] { try await client.removeWish(wishId) }
                popularWishes[book.id] = nil
            case .undoAdd, .undoAlreadyRead:
                if let bookId = popularBooks[book.id] { try await client.deleteBook(bookId) }
                popularBooks[book.id] = nil
            case let .known(known):
                popularKnown[book.id] = try await client.tellKnown(KnownStory(book.draft), known)
            case .undoKnown:
                if let key = popularKnown[book.id] { try await client.forgetKnown(key) }
                popularKnown[book.id] = nil
            // In the app's language already: no edition to await.
            case .await, .unawait:
                break
            case .notInterested:
                try await client.dismissPopular(book.key)
            case .reconsider:
                try await client.reconsiderPopular(book.key)
            }
            return true
        } catch {
            actionError = reportError(error)
            // Refused after the page had left: it is asked again.
            if !popular.contains(where: { $0.id == book.id }) {
                Task { await loadPopular() }
            }
            return false
        }
    }

    func stopAwaiting(_ edition: AwaitedEdition) async {
        do { try await client.stopAwaiting(edition.id) } catch { _ = reportError(error) }
    }

    /// The reading card's buttons. The figures follow through the change
    /// notice every write posts; a failure is said in an alert, the page kept.
    func finish(_ book: Book) async {
        do { try await client.finish(book.id) } catch { actionError = reportError(error) }
    }

    /// The book just finished, sent to the friends picked under its stars.
    func recommend(_ book: Book, to friendIds: [String]) async {
        do { _ = try await client.recommend(book.id, friendIds) } catch { actionError = reportError(error) }
    }

    /// Why the page sheet could not save, said in it; nil once saved.
    func recordPage(_ book: Book, page: Int?, then status: ReadingStatus?) async -> String? {
        do {
            try await client.recordPage(book.id, page, status)
            return nil
        } catch {
            return reportError(error)
        }
    }

    func rate(_ book: Book, stars: Double) async {
        do { try await client.rate(book.id, stars) } catch { actionError = reportError(error) }
    }

    func removeRating(_ book: Book) async {
        do { try await client.removeRating(book.id) } catch { actionError = reportError(error) }
    }

    /// What a button of the page could not do.
    var actionError: String?

}

/// One tile of the dashboard's news: a volume of a saga followed, or a
/// recording the reader awaits.
enum HomeRelease: Identifiable, Codable, Sendable {
    case volume(DiscoveryVolume)
    case awaited(AwaitedEdition)
    /// A favourite author's news the rows above do not hold: opened as
    /// Actualités opens it.
    case announced(UpcomingRelease)

    var id: String {
        switch self {
        case let .volume(release): release.id
        case let .awaited(edition): "awaited-\(edition.id)"
        case let .announced(release): "announced-\(release.id)"
        }
    }

    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; nil for what is announced undated.
    var date: String? {
        switch self {
        case let .volume(release): release.volume.date
        case let .awaited(edition): edition.date
        case let .announced(release): release.date
        }
    }

    /// Who announces it: its house, or the store of a recording.
    var announcer: String? {
        switch self {
        case let .volume(release): release.volume.release.announcer
        case let .awaited(edition): edition.release.announcer
        case let .announced(release): release.announcer
        }
    }

    /// Its cover's label in "Prochaines sorties": the day in a calendar leaf,
    /// as Découvrir's "Sorties à venir", and in the foot "Disponible" once
    /// out, "Annoncé" with no day known, else who announces it.
    var posterLabel: PosterLabel {
        let caption: String = switch date {
        case nil: String(localized: "Annoncé")
        case let date? where !ReleaseDateText.isUpcoming(date): String(localized: "Disponible")
        default: announcer ?? ""
        }
        return PosterLabel(caption: caption, releaseDate: date)
    }

    /// The title of a recording, lowercased: what a narrator's news of the
    /// same recording is matched on. Nil for a book.
    var recordingTitle: String? {
        switch self {
        case let .volume(release): release.saga.series.isAudio ? release.volume.title.titleKey : nil
        case let .awaited(edition): edition.format == .audiobook ? edition.title.titleKey : nil
        case let .announced(release): release.format == .audiobook ? release.title?.titleKey : nil
        }
    }

    /// The title an alert names it by.
    var title: String? {
        switch self {
        case let .volume(release): release.volume.title
        case let .awaited(edition): edition.title
        case let .announced(release): release.title
        }
    }

    /// What orders two releases out the same day: the saga, or the title.
    var name: String {
        switch self {
        case let .volume(release): release.saga.series.name
        case let .awaited(edition): edition.title
        case let .announced(release): release.title ?? release.seriesName ?? ""
        }
    }
}

/// A release alert tapped, which the home's hero turns to: two taps on the
/// same alert are two.
struct HeroFocus: Equatable, Sendable {
    let id = UUID()
    /// What the alert said; nil when it is not known.
    let alert: String?

    /// Whether the alert names this release: every one quotes its title, in
    /// the reader's language.
    func names(_ release: HomeRelease) -> Bool {
        guard let alert, let title = release.title, !title.isEmpty else { return false }
        return ["« \(title) »", "\"\(title)\""].contains { alert.localizedCaseInsensitiveContains($0) }
    }

    /// Whether it told a recording rather than a book.
    var tellsRecording: Bool {
        guard let alert else { return false }
        return alert.hasSuffix("en livre audio.") || alert.hasSuffix("as an audiobook.")
    }
}

import Foundation
import Testing
@testable import Shiori

@MainActor
struct HomeViewModelTests {
    @Test func favouriteAuthorsNewsJoinsTheReleasesByDateTheUndatedLast() {
        func announced(_ id: String, _ source: ReleaseSource, _ date: String?, hearted: Bool = true) -> UpcomingRelease {
            UpcomingRelease(
                id: id, source: source, format: .book, title: id, authors: ["Martha Wells"], date: date,
                coverURL: nil, seriesName: nil, volume: nil, author: nil, sagaRating: nil, sagaFavorite: false,
                favoriteAuthor: hearted
            )
        }
        let news = [
            announced("undated-wait", .awaited, nil),
            announced("next-novel", .author, "2999-01-15"),
            announced("saga-volume", .saga, "2999-01-01"),
            announced("dated-wait", .awaited, "2999-02-01"),
            announced("not-hearted", .author, "2999-01-10", hearted: false),
            announced("gone", .author, "2000-01-01"),
        ]
        let lined = HomeViewModel.withFavouriteAuthorsNews([], announced: news, today: "2026-12-11", since: "2026-11-11")
        #expect(lined.map(\.id) == ["announced-next-novel", "announced-undated-wait"])
    }

    /// A hearted author's work found among the recordings alone is one, its
    /// day being the recording's; found on both shelves, it is listed once, as
    /// the book.
    @Test func favouriteAuthorsNewsShowsTheRecordingOnlyWhenNoBookIs() {
        var author = AuthorDiscovery.preview.author
        author.favorite = true
        let row = AuthorDiscovery(
            author: author, next: AuthorDiscovery.preview.next, recent: [], awaited: [], sagas: []
        )
        let none = DiscoveryPage(rows: [], authors: [], unwatched: 0, followed: 0)
        let heard = DiscoveryPage(rows: [], authors: [row], unwatched: 0, followed: 1)

        let onlyHeard = HomeReleaseSources.favouriteAuthorsNews(books: none, audiobooks: heard, awaited: [])
        let both = HomeReleaseSources.favouriteAuthorsNews(books: heard, audiobooks: heard, awaited: [])

        #expect(onlyHeard.map(\.format) == [.audiobook])
        #expect(both.map(\.format) == [.book])
    }

    /// The web spells a work its own way for the book and for the recording:
    /// it is still one work, told as the book.
    @Test func aWorkSpelledTwoWaysIsListedOnce() {
        var author = AuthorDiscovery.preview.author
        author.favorite = true
        let page = { [author] (title: String) -> DiscoveryPage in
            let work = DiscoveredWork(
                title: title, date: "2999-01-15", isbn13: nil, coverURL: nil, seriesName: nil, volume: nil
            )
            let row = AuthorDiscovery(author: author, next: work, recent: [], awaited: [], sagas: [])
            return DiscoveryPage(rows: [], authors: [row], unwatched: 0, followed: 1)
        }
        let news = HomeReleaseSources.favouriteAuthorsNews(
            books: page("L'Éveil d'Endymion"), audiobooks: page("L’éveil d’Endymion"), awaited: []
        )
        #expect(news.map(\.format) == [.book])
    }

    /// A recording its author's watch and its narrator's both tell is one
    /// release, the author's.
    @Test func aRecordingToldByItsAuthorAndItsNarratorIsShownOnce() {
        let byAuthor = UpcomingRelease(
            id: "by-author", source: .author, format: .audiobook, title: "La Dernière Mission de Gwendy",
            authors: ["Stephen King"], date: "2026-12-10", coverURL: nil, seriesName: nil, volume: nil,
            author: nil, sagaRating: nil, sagaFavorite: false, favoriteAuthor: true
        )
        let byNarrator = HomeReleaseSources.narratorsNews(NarratorNews(
            id: "chemin~gwendy", narratorKey: "chemin", narrator: "Pascale Chemin",
            title: "La dernière Mission de Gwendy", authors: ["Stephen King"], date: "2026-12-10",
            coverURL: nil, format: .audiobook
        ))
        let lined = HomeViewModel.withFavouriteAuthorsNews(
            [], announced: [byAuthor, byNarrator], today: "2026-12-11", since: "2026-11-11"
        )
        #expect(lined.map(\.id) == ["announced-by-author"])
    }

    /// A work out lately, which the morning alert told, joins the ones out
    /// by its day: the alert's tap opens the home.
    @Test func favouriteAuthorsWorkOutLatelyJoinsTheOnesOut() {
        let out = UpcomingRelease(
            id: "out", source: .author, format: .book, title: "Out", authors: ["Martha Wells"], date: "2026-12-10",
            coverURL: nil, seriesName: nil, volume: nil, author: nil, sagaRating: nil, sagaFavorite: false,
            favoriteAuthor: true
        )
        let lined = HomeViewModel.withFavouriteAuthorsNews(
            [.volume(.preview)], announced: [out], today: "2026-12-11", since: "2026-11-11"
        )
        #expect(lined.map(\.id) == [HomeRelease.volume(.preview).id, "announced-out"])
    }

    /// The rail reads as one line of days: the ones out, oldest first, then
    /// what is to come, soonest first.
    @Test func releasesLineUpByDay() {
        let work = { (id: String, date: String) in
            UpcomingRelease(
                id: id, source: .author, format: .book, title: id, authors: ["Martha Wells"], date: date,
                coverURL: nil, seriesName: nil, volume: nil, author: nil, sagaRating: nil, sagaFavorite: false,
                favoriteAuthor: true
            )
        }
        let lined = HomeViewModel.withFavouriteAuthorsNews(
            [],
            announced: [
                work("dec-24", "2026-12-24"), work("dec-11", "2026-12-11"), work("jan-07", "2999-01-07"),
                work("dec-03", "2026-12-03"), work("jan-02", "2999-01-02"),
            ],
            today: "2026-12-28", since: "2026-11-28"
        )
        #expect(lined.map(\.id) == [
            "announced-dec-03", "announced-dec-11", "announced-dec-24", "announced-jan-02", "announced-jan-07",
        ])
    }

    /// A hearted narrator's recording out lately joins the line, as its alert
    /// told; one still to come, or out before the window, stays Actualités'.
    @Test func narratorsRecordingOutLatelyJoinsTheLine() {
        let news = { (id: String, date: String) in
            HomeReleaseSources.narratorsNews(NarratorNews(
                id: "kneip~\(id)", narratorKey: "kneip", narrator: "Frédéric Kneip", title: id,
                authors: ["Isaac Asimov"], date: date, coverURL: nil, format: .audiobook
            ))
        }
        let lined = HomeViewModel.withFavouriteAuthorsNews(
            [.volume(.preview)],
            announced: [news("out", "2026-12-10"), news("old", "2026-10-01"), news("soon", "2099-01-01")],
            today: "2026-12-11", since: "2026-11-11"
        )
        #expect(lined.map(\.id) == [HomeRelease.volume(.preview).id, "announced-narrator~kneip~out"])
        #expect(!lined.contains { $0.id.hasSuffix("old") || $0.id.hasSuffix("soon") })
    }

    /// A recording says who reads it on the hero as on its page, whoever's
    /// watch found it: an author's names its narrators too.
    @Test func anAuthorsRecordingNamesWhoReadsIt() throws {
        var release = UpcomingRelease(
            id: "author~simmons~endymion", source: .author, format: .audiobook, title: "L'Éveil d'Endymion",
            authors: ["Dan Simmons"], date: "2026-12-10", coverURL: nil, seriesName: nil, volume: nil,
            author: .init(key: "dan-simmons", name: "Dan Simmons", favorite: true, portraitURL: nil),
            sagaRating: nil, sagaFavorite: false, favoriteAuthor: true
        )
        release.narrators = ["Matthieu Dahan", "Kelly Marot"]
        release.narratorKeys = ["matthieu-dahan", "kelly-marot"]

        guard case let .work(work, _, author) = UpcomingReleaseDestination.immediate(release) else {
            Issue.record("An author's titled recording opens on its page")
            return
        }
        let opened = work.release(author: author).book(id: "opened")

        for book in [release.cover, opened] {
            #expect(book.authorDestinations.map(\.key) == ["dan-simmons"])
            #expect(book.narratorDestinations.map(\.key) == ["matthieu-dahan", "kelly-marot"])
        }
    }

    /// A popular book opens with the people its list already names.
    @Test func aPopularBookOpensWithItsAuthorsAndNarrators() {
        var book = AcclaimedBook.previews[0]
        book.release.authors = ["Terry Pratchett", "Neil Gaiman"]
        book.release.authorKeys = ["terry-pratchett", "neil-gaiman"]
        book.release.narrators = ["Kelly Marot"]
        book.release.narratorKeys = ["kelly-marot"]

        let opened = book.work.release(author: "Terry Pratchett").book(id: "opened")

        #expect(opened.authorDestinations.map(\.key) == ["terry-pratchett", "neil-gaiman"])
        #expect(opened.narratorDestinations.map(\.key) == ["kelly-marot"])
    }

    /// A narrator's recording opens on its own page, never on the narrator,
    /// and its author line on whoever wrote it, held in the library or not.
    @Test func aNarratorsRecordingOpensItselfAndItsAuthor() {
        let release = HomeReleaseSources.narratorsNews(NarratorNews(
            id: "kneip~fondation", narratorKey: "kneip", narrator: "Frédéric Kneip", title: "Fondation",
            authors: ["Isaac Asimov"], date: "2026-12-10", coverURL: nil, format: .audiobook,
            authorKeys: ["isaac-asimov"]
        ))

        guard case let .recording(work, narratorKey, author) = UpcomingReleaseDestination.immediate(release) else {
            Issue.record("opens something else than the recording")
            return
        }
        #expect(work.title == "Fondation")
        #expect(work.format == .audiobook)
        #expect(work.release(author: author).narrators == ["Frédéric Kneip"])
        // The hero's lines, as on the page of a book held.
        let tile = HomePage.releaseTile(.announced(release))
        #expect(tile.narratorDestinations == [NarratorDestination(key: "kneip", name: "Frédéric Kneip")])
        #expect(tile.authorDestinations == [AuthorDestination(key: "isaac-asimov", name: "Isaac Asimov")])
        #expect(narratorKey == "kneip")
        #expect(author == "Isaac Asimov")
        // The narrator's pill still leads to them.
        #expect(UpcomingReleaseDestination.narrator(of: release)?.key == "kneip")
    }

    /// A recording two hearted narrators read together is one release.
    @Test func aRecordingReadByTwoNarratorsIsShownOnce() {
        let news = ["kneip", "gallienne"].map { key in
            HomeReleaseSources.narratorsNews(NarratorNews(
                id: "\(key)~duo", narratorKey: key, narrator: key, title: "Duo",
                authors: ["Isaac Asimov"], date: "2026-12-10", coverURL: nil, format: .audiobook
            ))
        }
        let lined = HomeViewModel.withFavouriteAuthorsNews(
            [], announced: news, today: "2026-12-11", since: "2026-11-11"
        )
        #expect(lined.map(\.id) == ["announced-narrator~kneip~duo"])
    }

    @Test func loadShowsTheDashboardAndItsReleases() async {
        let viewModel = HomeViewModel(client: .preview, caching: false)
        #expect(viewModel.dashboard == nil)

        await viewModel.loadOnAppear()

        #expect(viewModel.dashboard != nil)
        #expect(viewModel.errorMessage == nil)
        #expect(viewModel.isLoading == false)
    }

    @Test func seenReleaseStaysUntilThePageIsLeftThenStaysAway() async {
        let suite = "home-seen-\(UUID().uuidString)"
        let store = SeenReleases(defaults: { UserDefaults(suiteName: suite)! })
        let viewModel = HomeViewModel(client: .preview, caching: false, seenStore: store)
        let release = HomeRelease.volume(.preview)

        viewModel.see(release)
        #expect(viewModel.hiddenReleases.isEmpty)
        #expect(store.all == [release.id])

        await viewModel.releaseTaken()
        #expect(viewModel.hiddenReleases == [release.id])

        viewModel.unsee(release)
        #expect(viewModel.hiddenReleases.isEmpty)
        #expect(store.all.isEmpty)
    }

    @Test func hiddenReleaseLeavesTheHeroAloneBeforeThePageIsLeft() {
        let suite = "home-hidden-\(UUID().uuidString)"
        let store = SeenReleases(defaults: { UserDefaults(suiteName: suite)! })
        let viewModel = HomeViewModel(client: .preview, caching: false, seenStore: store)
        let release = HomeRelease.volume(.preview)

        viewModel.see(release)
        viewModel.hideFromHero(.release(release))

        #expect(viewModel.hiddenReleases == [release.id])
    }

    @Test func hiddenDiscoveryLeavesTheLineAndTheOnesTakenStay() async {
        let full = MonthlyDiscoveries.preview
        let hidden = full.suggestions[0], taken = full.suggestions[1]
        var client = HomeClient.preview
        client.discoveries = { full }
        let viewModel = HomeViewModel(client: client, caching: false)
        await viewModel.loadDiscoveries()

        viewModel.hold(hidden)
        viewModel.hold(taken)
        viewModel.hideFromHero(.discovery(hidden))

        #expect(viewModel.discoveries?.suggestions.map(\.id) == full.suggestions.dropFirst().map(\.id))
    }

    @Test func recommendationRefusedAfterItLeftLeadsAgain() async {
        var client = HomeClient.preview
        client.dismissRecommendation = { _, _ in throw Boom() }
        let viewModel = HomeViewModel(client: client, caching: false)
        let recommendation = ReceivedRecommendation.preview

        viewModel.hideFromHero(.recommendation(recommendation))
        let taken = await viewModel.dismiss(recommendation, dismissed: true)

        #expect(!taken)
        #expect(viewModel.recommendations.map(\.id) == [recommendation.id])
    }

    @Test func recommendationTakenStaysThroughTheReloadUntilItsButtonHasFilled() async {
        let recommendation = ReceivedRecommendation.preview
        let awaited = Calls()
        var client = HomeClient.preview
        // The server drops it once something was made of it.
        client.recommendations = { awaited.all.isEmpty ? [recommendation] : [] }
        client.awaitRecommended = { _, _, _ in awaited.record("edition"); return "edition" }
        let viewModel = HomeViewModel(client: client, caching: false)
        await viewModel.load()

        #expect(await viewModel.take(recommendation, .awaitEdition(.audiobook)))
        await viewModel.load()
        #expect(viewModel.recommendations.map(\.id) == [recommendation.id])

        viewModel.hideFromHero(.recommendation(recommendation))
        await viewModel.load()
        #expect(viewModel.recommendations.isEmpty)
    }

    @Test func recommendationTakenLeavesWithThePage() async {
        let recommendation = ReceivedRecommendation.preview
        var client = HomeClient.preview
        client.recommendations = { [recommendation] }
        client.wishRecommended = { _, _, _ in "wish" }
        let viewModel = HomeViewModel(client: client, caching: false)
        await viewModel.load()

        #expect(await viewModel.take(recommendation, .wish(.book)))
        await viewModel.releaseTaken()

        #expect(viewModel.recommendations.isEmpty)
    }

    @Test func recommendationWhoseTakeWasRefusedAfterItLeftLeadsAgain() async {
        let recommendation = ReceivedRecommendation.preview
        var client = HomeClient.preview
        client.wishRecommended = { _, _, _ in throw Boom() }
        let viewModel = HomeViewModel(client: client, caching: false)

        #expect(await viewModel.take(recommendation, .wish(.book)) == false)
        #expect(viewModel.recommendations.map(\.id) == [recommendation.id])
    }

    @Test func releaseTakenIsSeenOnceItLeaves() {
        let suite = "home-taken-\(UUID().uuidString)"
        let store = SeenReleases(defaults: { UserDefaults(suiteName: suite)! })
        let viewModel = HomeViewModel(client: .preview, caching: false, seenStore: store)
        let release = HomeRelease.volume(.preview)

        viewModel.hideFromHero(.release(release))

        #expect(viewModel.hiddenReleases == [release.id])
        #expect(store.all == [release.id])
    }

    @Test func choiceTakenBackOnItsWayIsUndoneOnceTheServerHasIt() async {
        let takes = HeroTakes()
        let asked = Calls()
        takes.take("page", .wish(.book)) { choice in
            asked.record(choice == nil ? "undo" : "wish")
            try? await Task.sleep(for: .milliseconds(600))
            return true
        }
        await eventually { takes.isTakenHere("page") }

        takes.take("page", nil) { choice in
            asked.record(choice == nil ? "undo" : "wish")
            return true
        }
        #expect(!takes.isTakenHere("page"))
        // Chosen again before the first one was answered: sent last, and kept.
        takes.take("page", .awaitEdition(.book)) { _ in
            asked.record("await")
            return true
        }
        await eventually { asked.all.count == 3 && takes.isTakenHere("page") }

        #expect(asked.all == ["wish", "undo", "await"])
        #expect(takes.state(of: "page", server: nil) == .awaited(.book))
    }

    @Test func choiceRefusedOnceTakenBackLeavesNothingToUndo() async {
        let takes = HeroTakes()
        let asked = Calls()
        let answered = Flag()
        takes.take("page", .wish(.book)) { _ in
            while !answered.isOn { try? await Task.sleep(for: .milliseconds(10)) }
            asked.record("wish")
            return false
        }
        await eventually { takes.isTakenHere("page") }
        takes.take("page", nil) { _ in
            asked.record("undo")
            return true
        }
        answered.isOn = true
        await eventually { asked.all.count == 1 }
        try? await Task.sleep(for: .milliseconds(50))

        #expect(asked.all == ["wish"])
        #expect(!takes.isTakenHere("page"))
    }

    @Test func releaseTakenAsThePageIsLeftIsSeenOnceAnswered() async {
        let suite = "home-left-\(UUID().uuidString)"
        let store = SeenReleases(defaults: { UserDefaults(suiteName: suite)! })
        let answered = Flag()
        var client = HomeClient.preview
        client.wish = { _ in
            while !answered.isOn { try await Task.sleep(for: .milliseconds(10)) }
            return "wish"
        }
        let viewModel = HomeViewModel(client: client, caching: false, seenStore: store)
        let release = HomeRelease.volume(.preview)

        let taking = Task { await viewModel.take(release, .wish(.book)) }
        try? await Task.sleep(for: .milliseconds(50))
        await viewModel.releaseTaken()
        answered.isOn = true

        #expect(await taking.value)
        #expect(store.all == [release.id])
    }

    @Test func rowsHeldKeepTheirOrderWhateverTheOrderTheyWereTakenIn() {
        struct Row: Identifiable, Equatable { let id: String }
        let shown = ["a", "b", "c", "d"].map(Row.init)

        let kept = [shown[1], shown[3]].keeping([shown[2], shown[0]], asIn: shown)

        #expect(kept == shown)
    }

    @Test func failureOverNothingIsSaid() async {
        var client = HomeClient.preview
        client.dashboard = { throw Boom() }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.dashboard == nil)
        #expect(viewModel.errorMessage != nil)
    }

    @Test func failureOverFiguresKeepsThem() async {
        let fails = Flag()
        var client = HomeClient.preview
        client.dashboard = {
            if fails.isOn { throw Boom() }
            return .preview
        }
        let viewModel = HomeViewModel(client: client, caching: false)
        await viewModel.load()

        fails.isOn = true
        await viewModel.load()

        #expect(viewModel.dashboard != nil)
    }

    /// Back from the background, the reload takes a few seconds: a pull in
    /// the meantime, or a write's notice, waits for it and asks once more,
    /// rather than returning at once over the figures still on screen.
    @Test func reloadAskedDuringALoadWaitsForItAndAsksAgain() async {
        let calls = Calls()
        let answered = Flag()
        var client = HomeClient.preview
        client.dashboard = {
            calls.record("dashboard")
            while !answered.isOn { try await Task.sleep(for: .milliseconds(10)) }
            return .preview
        }
        let viewModel = HomeViewModel(client: client, caching: false)
        let onReturn = Task { await viewModel.load() }
        await eventually { calls.all.count == 1 }

        let pull = Task { await viewModel.load() }
        try? await Task.sleep(for: .milliseconds(50))
        answered.isOn = true
        await pull.value

        #expect(calls.all == ["dashboard", "dashboard"])
        #expect(viewModel.isLoading == false)
        await onReturn.value
    }

    /// Between midnight and the server's own midnight (UTC) the server still
    /// says an edition out today is announced: it must lead the line anyway.
    @Test func editionOutTodayStaysWhileTheServerStillSaysAnnounced() async {
        let today = Date.now.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
        let base = AwaitedEdition.preview
        let edition = AwaitedEdition(
            id: base.id, format: base.format, state: .announced, title: base.title,
            originalTitle: base.originalTitle, originalLanguage: base.originalLanguage,
            authors: base.authors, date: today, coverURL: nil, storeURL: base.storeURL,
            awaitedAt: base.awaitedAt, bookId: base.bookId, ownerId: base.ownerId
        )
        var client = HomeClient.preview
        client.awaited = { format in format == .audiobook ? [edition] : [] }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.releases.contains { $0.id == HomeRelease.awaited(edition).id })
    }

    @Test func releasesLeftOutWhenAFormatCannotBeRead() async {
        var client = HomeClient.preview
        client.discovery = { format in
            guard format == .book else { throw Boom() }
            return DiscoveryPage(rows: [.preview], authors: [], unwatched: 0, followed: 1)
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.releases.isEmpty)
        #expect(viewModel.dashboard != nil)
    }

    /// The opening asks the dashboard and the discoveries in one request, and
    /// the releases' four sections in another: none of them alone.
    @Test func openingAsksTwoComposedRequests() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.dashboard = { calls.record("dashboard"); return .preview }
        client.discoveries = { calls.record("discoveries"); return .preview }
        client.discovery = { _ in calls.record("discovery"); throw Boom() }
        client.awaited = { _ in calls.record("awaited"); return [] }
        client.opening = { HomeOpening(dashboard: .preview, discoveries: .preview) }
        let edition = Self.editionOutToday
        client.releaseSources = {
            HomeReleaseSources(
                books: DiscoveryPage(rows: [.preview], authors: [], unwatched: 0, followed: 1),
                audiobooks: DiscoveryPage(rows: [], authors: [], unwatched: 0, followed: 0),
                awaited: [edition]
            )
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(calls.all.isEmpty)
        #expect(viewModel.dashboard != nil)
        #expect(viewModel.discoveries == .preview)
        #expect(viewModel.releases.contains { $0.id == HomeRelease.awaited(edition).id })
    }

    /// A field in error loses the whole composed answer: each section is then
    /// asked alone, and the ones that answer are still drawn.
    @Test func composedFieldInErrorAsksEachSectionAlone() async {
        var client = HomeClient.preview
        client.opening = { throw APIError.graphQL(messages: ["monthlyDiscoveries failed"]) }
        client.releaseSources = { throw APIError.graphQL(messages: ["awaitedEditions failed"]) }
        let edition = Self.editionOutToday
        client.awaited = { format in
            guard format == .audiobook else { throw Boom() }
            return [edition]
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.dashboard != nil)
        #expect(viewModel.errorMessage == nil)
        #expect(viewModel.releases.contains { $0.id == HomeRelease.awaited(edition).id })
    }

    /// An edition awaited out today, which always leads the line.
    private static var editionOutToday: AwaitedEdition {
        let today = Date.now.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
        let base = AwaitedEdition.preview
        return AwaitedEdition(
            id: base.id, format: base.format, state: .announced, title: base.title,
            originalTitle: base.originalTitle, originalLanguage: base.originalLanguage,
            authors: base.authors, date: today, coverURL: nil, storeURL: base.storeURL,
            awaitedAt: base.awaitedAt, bookId: base.bookId, ownerId: base.ownerId
        )
    }

    /// Offline, the sections are not asked one by one: they would only fail
    /// as many times.
    @Test func composedNetworkFailureIsNotAskedAgainBySection() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.dashboard = { calls.record("dashboard"); return .preview }
        client.discovery = { _ in calls.record("discovery"); throw Boom() }
        client.opening = { throw URLError(.notConnectedToInternet) }
        client.releaseSources = { throw URLError(.notConnectedToInternet) }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(calls.all.isEmpty)
        #expect(viewModel.dashboard == nil)
    }

    @Test func monthWithoutItsSelectionGetsOneMadeOnceTheShelfIsKnown() async {
        let calls = Calls()
        let month = MonthlyDiscoveries.month(of: .now)
        var client = HomeClient.preview
        client.discoveries = {
            calls.record("read")
            return MonthlyDiscoveries(month: month, status: .none, suggestions: [])
        }
        client.lookUpDiscoveries = {
            calls.record("lookUp")
            return MonthlyDiscoveries(month: month, status: .ready, suggestions: [.preview])
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()
        await eventually { viewModel.discoveries?.status == .ready }

        #expect(calls.all.contains("lookUp"))
        #expect(viewModel.isSearchingDiscoveries == false)
    }

    /// Holds an answer back until the test opens it.
    private final class Gate: Sendable {
        private let stream: AsyncStream<Void>
        private let continuation: AsyncStream<Void>.Continuation
        init() { (stream, continuation) = AsyncStream.makeStream(of: Void.self) }
        func open() { continuation.finish() }
        func wait() async { for await _ in stream {} }
    }

    /// A home whose look for the month's selection waits on the gate.
    private func looking(
        _ status: MonthlyDiscoveries.Status, gate: Gate, calls: Calls = Calls(), shownAfter: Duration,
        answer: @escaping @Sendable () throws -> MonthlyDiscoveries
    ) -> HomeViewModel {
        let month = MonthlyDiscoveries.month(of: .now)
        var client = HomeClient.preview
        client.discoveries = { MonthlyDiscoveries(month: month, status: status, suggestions: []) }
        client.lookUpDiscoveries = {
            calls.record("lookUp")
            await gate.wait()
            return try answer()
        }
        return HomeViewModel(client: client, caching: false, searchShownAfter: shownAfter)
    }

    @Test func selectionBeingMadeIsSaidUntilItComes() async {
        let gate = Gate()
        let viewModel = looking(.none, gate: gate, shownAfter: .milliseconds(20)) {
            MonthlyDiscoveries(month: MonthlyDiscoveries.month(of: .now), status: .ready, suggestions: [.preview])
        }

        await viewModel.load()
        await eventually { viewModel.isSearchingDiscoveries }
        #expect(viewModel.isSearchingDiscoveries)

        gate.open()
        await eventually { viewModel.discoveries?.status == .ready && !viewModel.isSearchingDiscoveries }
        #expect(!viewModel.isSearchingDiscoveries)
        #expect(viewModel.discoveries?.suggestions.count == 1)
    }

    /// A server with nothing to make answers at once: the page would flash.
    @Test func aLookJustAskedIsNotYetSaid() async {
        let gate = Gate()
        let calls = Calls()
        let viewModel = looking(.none, gate: gate, calls: calls, shownAfter: .seconds(3600)) { throw CancellationError() }

        await viewModel.load()
        await eventually { calls.all.contains("lookUp") }
        try? await Task.sleep(for: .milliseconds(100))
        #expect(calls.all.contains("lookUp"))
        #expect(!viewModel.isSearchingDiscoveries)
        gate.open()
    }

    /// Made elsewhere already: no need to wait to know it. Given up on, the
    /// page leaves.
    @Test func aSelectionKnownToBeMadeIsSaidAtOnceAndLeavesWithTheLook() async {
        let gate = Gate()
        let viewModel = looking(.searching, gate: gate, shownAfter: .seconds(3600)) { throw CancellationError() }

        await viewModel.load()
        await eventually { viewModel.isSearchingDiscoveries }
        #expect(viewModel.isSearchingDiscoveries)

        gate.open()
        await eventually { !viewModel.isSearchingDiscoveries }
        #expect(!viewModel.isSearchingDiscoveries)
    }

    @Test func selectionIsNotDueWhileBooksOrRatingsAreMissing() {
        let month = MonthlyDiscoveries.month(of: .now)
        func isDue(needsRatings: Bool, booksNeeded: Int) -> Bool {
            HomeViewModel.selectionIsDue(MonthlyDiscoveries(
                month: month, status: .none, suggestions: [],
                needsRatings: needsRatings, booksNeeded: booksNeeded, booksRequired: 10
            ))
        }
        #expect(!isDue(needsRatings: false, booksNeeded: 3))
        #expect(!isDue(needsRatings: true, booksNeeded: 0))
        #expect(isDue(needsRatings: false, booksNeeded: 0))
    }

    @Test func selectionIsNotAskedBeforeTheFirstBook() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.dashboard = { .empty }
        client.discoveries = { MonthlyDiscoveries(month: MonthlyDiscoveries.month(of: .now), status: .none, suggestions: []) }
        client.lookUpDiscoveries = {
            calls.record("lookUp")
            return .preview
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()
        await viewModel.loadDiscoveries()

        #expect(calls.all.isEmpty)
    }

    @Test func selectionAlreadyMadeIsNotAskedAgain() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.discoveries = { MonthlyDiscoveries(month: MonthlyDiscoveries.month(of: .now), suggestions: [.preview]) }
        client.lookUpDiscoveries = {
            calls.record("lookUp")
            return .preview
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        await viewModel.load()
        await viewModel.loadDiscoveries()

        #expect(calls.all.isEmpty)
    }

    @Test func takenDiscoveryStaysUntilThePageIsLeft() async {
        let full = MonthlyDiscoveries.preview
        let taken = full.suggestions[1]
        let gone = Flag()
        var client = HomeClient.preview
        // Once added, the server leaves the book out of the month's line.
        client.discoveries = {
            gone.isOn
                ? MonthlyDiscoveries(month: full.month, suggestions: full.suggestions.filter { $0.id != taken.id })
                : full
        }
        let viewModel = HomeViewModel(client: client, caching: false)
        await viewModel.loadDiscoveries()

        viewModel.hold(taken)
        gone.isOn = true
        await viewModel.loadDiscoveries()

        #expect(viewModel.discoveries?.suggestions.map(\.id) == full.suggestions.map(\.id))

        await viewModel.releaseTaken()

        #expect(viewModel.discoveries?.suggestions.contains { $0.id == taken.id } == false)
    }

    @Test func alreadyReadTakenBackLeavesTheShelf() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.addBook = { draft in
            calls.record("add \(draft.status)")
            return "book-1"
        }
        client.deleteBook = { calls.record("delete \($0)") }
        let viewModel = HomeViewModel(client: client, caching: false)
        let suggestion = Suggestion.preview

        #expect(await viewModel.choose(suggestion, .alreadyRead(.book, hidden: false)))
        #expect(await viewModel.choose(suggestion, .undoAlreadyRead))

        #expect(calls.all == ["add \(ReadingStatus.read)", "delete book-1"])
    }

    @Test func aStoryToldKnownEntersNoShelfAndIsForgottenOnceTakenBack() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.addBook = { _ in
            calls.record("add")
            return "book-1"
        }
        client.tellKnown = { story, known in
            calls.record("known \(story.title) \(known.how) \(known.liked.map(String.init) ?? "")")
            return "key"
        }
        client.forgetKnown = { calls.record("forget \($0)") }
        let viewModel = HomeViewModel(client: client, caching: false)
        let suggestion = Suggestion.preview, recommendation = ReceivedRecommendation.preview
        let liked = KnownAs(how: .watched, liked: true)

        #expect(await viewModel.choose(suggestion, .known(liked)))
        #expect(await viewModel.choose(suggestion, .undoKnown))
        #expect(await viewModel.take(recommendation, .known(KnownAs(how: .read))))
        #expect(await viewModel.take(recommendation, nil))

        #expect(calls.all == [
            "known \(suggestion.title) watched true", "forget key",
            "known \(recommendation.title) read ", "forget key",
        ])
    }

    @Test func refusedChoiceIsSaidAndAnsweredFalse() async {
        struct Refused: Error {}
        var client = HomeClient.preview
        client.addBook = { _ in throw Refused() }
        let viewModel = HomeViewModel(client: client, caching: false)

        #expect(await viewModel.choose(.preview, .alreadyRead(.book, hidden: false)) == false)
        #expect(viewModel.actionError != nil)
    }

    /// « Ne pas partager » ticked in the hero's "+ Ajouter": hidden by the
    /// first write, whatever the page puts forward.
    @Test func aBookTakenFromTheHeroWithoutSharingIsAddedHidden() async {
        let sent = Calls()
        var client = HomeClient.preview
        client.addBook = { draft in
            sent.record("book \(draft.hidden)")
            return "book-1"
        }
        client.addRecommended = { _, _, _, _, hidden in
            sent.record("recommended \(hidden)")
            return "book-2"
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        #expect(await viewModel.choose(Suggestion.preview, .add(.book, hidden: true)))
        #expect(await viewModel.take(ReceivedRecommendation.preview, .add(.toRead, .book, hidden: true)))
        #expect(await viewModel.choose(Suggestion.preview, .alreadyRead(.book, hidden: false)))

        #expect(sent.all == ["book true", "recommended true", "book false"])
    }

    @Test func aReleaseOrAPopularBookTakenWithoutSharingIsAddedHidden() async {
        let sent = Calls()
        var client = HomeClient.preview
        client.addBook = { draft in
            sent.record("\(draft.status) \(draft.hidden)")
            return "book-1"
        }
        let viewModel = HomeViewModel(client: client, caching: false)

        #expect(await viewModel.take(HomeRelease.volume(.preview), .add(.toRead, .book, hidden: true)))
        #expect(await viewModel.choose(AcclaimedBook.previews[0], .add(.book, hidden: true)))
        #expect(await viewModel.choose(AcclaimedBook.previews[0], .alreadyRead(.book, hidden: true)))
        #expect(await viewModel.take(HomeRelease.volume(.preview), .add(.read, .book, hidden: false)))

        #expect(sent.all == ["toRead true", "toRead true", "read true", "read false"])
    }

    @Test func recommendationTakenFromTheHeroIsTakenBackByItsCapsule() async {
        let calls = Calls()
        var client = HomeClient.preview
        client.addRecommended = { friendId, bookId, status, format, _ in
            calls.record("add \(friendId) \(bookId) \(status) \(format)")
            return "book-1"
        }
        client.deleteBook = { calls.record("delete \($0)") }
        client.awaitRecommended = { _, _, format in
            calls.record("await \(format)")
            return "edition-1"
        }
        client.stopAwaiting = { calls.record("stop \($0)") }
        let viewModel = HomeViewModel(client: client, caching: false)
        let recommendation = ReceivedRecommendation.preview

        #expect(await viewModel.take(recommendation, .add(.read, .book, hidden: false)))
        #expect(await viewModel.take(recommendation, nil))
        #expect(await viewModel.take(recommendation, .awaitEdition(.audiobook)))
        #expect(await viewModel.take(recommendation, nil))

        #expect(calls.all == [
            "add \(recommendation.friendId) \(recommendation.bookId) \(CopiedStatus.read) \(BookFormat.book)",
            "delete book-1",
            "await \(ReleaseFormat.audiobook)",
            "stop edition-1",
        ])
    }

    @Test func refusedRecommendationIsSaidAndAnsweredFalse() async {
        struct Refused: Error {}
        var client = HomeClient.preview
        client.wishRecommended = { _, _, _ in throw Refused() }
        let viewModel = HomeViewModel(client: client, caching: false)

        #expect(await viewModel.take(.preview, .wish(.book)) == false)
        #expect(viewModel.actionError != nil)
    }
}

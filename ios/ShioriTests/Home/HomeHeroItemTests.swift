import Foundation
import Testing
@testable import Shiori

/// The carousel's line: what came out, then what comes out within the week,
/// then the discoveries, and how near each release is said.
struct HomeHeroItemTests {
    /// Wednesday 28 October 2026, at noon on the phone's calendar.
    private let today = Calendar.current.date(from: DateComponents(year: 2026, month: 10, day: 28, hour: 12))!

    private func release(_ number: Int, _ date: String?) -> HomeRelease {
        let next = SagaDiscovery.preview.releases.next!
        let volume = DiscoveredVolume(number: number, title: next.title, date: date, isbn13: nil, coverURL: nil)
        return .volume(DiscoveryVolume(saga: .preview, volume: volume))
    }

    private func dates(_ items: [HomeHeroItem]) -> [String?] {
        items.compactMap { item in
            guard case let .release(release) = item else { return nil }
            return release.date
        }
    }

    @Test func outFirstNewestFirstThenThisMonthThenComing() {
        let releases = [
            release(1, "2026-11-02"),
            release(2, "2026-10-26"),
            release(3, "2026-10"),
            release(4, "2026-10-28"),
            release(5, "2026-10-29"),
            release(6, "2026-10-03"),
        ]
        let items = HomeHeroItem.items(releases: releases, discoveries: [], today: today)
        #expect(dates(items) == ["2026-10-28", "2026-10-26", "2026-10-03", "2026-10", "2026-10-29", "2026-11-02"])
    }

    /// A favourite author's work leads once out, the day its alert is sent:
    /// to come, it stays in the releases rail.
    @Test func showsAnAuthorsWorkOnceOutAndTurnsToIt() {
        func work(_ id: String, _ date: String) -> HomeRelease {
            .announced(UpcomingRelease(
                id: id, source: .author, format: .book, title: id, authors: ["Martha Wells"], date: date,
                coverURL: nil, seriesName: nil, volume: nil, author: nil, sagaRating: nil, sagaFavorite: false,
                favoriteAuthor: true
            ))
        }
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-29"), work("coming", "2026-10-30"), work("out", "2026-10-28")],
            discoveries: [], today: today
        )
        #expect(items.map(\.id) == ["release-announced-out", "release-\(release(1, "2026-10-29").id)"])
        #expect(HomeHeroItem.newestReleaseOut(in: items, today: today) == "release-announced-out")
    }

    /// The alert's own release, not the newest: even out before the line's
    /// window, and the recording when a book shares its title.
    @Test func turnsToTheReleaseTheAlertNames() {
        func work(_ id: String, _ title: String, _ date: String, _ format: BookFormat = .book) -> HomeRelease {
            .announced(UpcomingRelease(
                id: id, source: .author, format: format, title: title, authors: ["Martha Wells"], date: date,
                coverURL: nil, seriesName: nil, volume: nil, author: nil, sagaRating: nil, sagaFavorite: false,
                favoriteAuthor: true
            ))
        }
        let early = Calendar.current.date(from: DateComponents(year: 2026, month: 11, day: 2, hour: 12))!
        let releases = [
            work("newest", "Autre", "2026-11-02"), work("book", "Fondation", "2026-10-20"),
            work("audio", "Fondation", "2026-10-20", .audiobook), work("old", "Ancien", "2026-10-20"),
        ]
        func page(_ alert: String?) -> HomeHeroItem.ID? {
            let focus = HeroFocus(alert: alert)
            let items = HomeHeroItem.items(releases: releases, discoveries: [], told: focus, today: early)
            #expect(!items.contains { $0.id == "release-announced-old" })
            return HomeHeroItem.page(told: focus, in: items, today: early)
        }
        #expect(page("« Fondation » de Martha Wells est sorti.") == "release-announced-book")
        #expect(page("« Fondation », lu par Frédéric Kneip, est sorti en livre audio.") == "release-announced-audio")
        #expect(page("\"Fondation\" by Martha Wells is out.") == "release-announced-book")
        #expect(page("« Inconnu » est sorti.") == "release-announced-newest")
        #expect(page(nil) == "release-announced-newest")
    }

    @Test func leavesOutWhatIsTooFarOrUndated() {
        let releases = [
            release(1, "2026-11-04"),
            release(2, "2026-11"),
            release(3, "2027"),
            release(4, nil),
            release(5, "2026-09-30"),
        ]
        let items = HomeHeroItem.items(releases: releases, discoveries: [], today: today)
        #expect(dates(items) == [])
    }

    @Test func closesOnTheCallToRateWhenNothingIsRated() {
        let unrated = MonthlyDiscoveries(month: "2026-10", status: .none, suggestions: [], needsRatings: true)
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-26")],
            discoveries: unrated.shownOnHome,
            needsRatingsMonth: unrated.needsRatingsMonth,
            today: today
        )
        #expect(items.map(\.id).last == "needs-ratings-2026-10")
        let rated = MonthlyDiscoveries(month: "2026-10", status: .none, suggestions: [])
        #expect(rated.needsRatingsMonth == nil)
    }

    @Test func aShelfJustBegunShowsHowManyBooksAreMissingBeforeThePopularOnes() {
        let begun = MonthlyDiscoveries(
            month: "2026-10", status: .none, suggestions: [], needsRatings: true, booksNeeded: 3, booksRequired: 10
        )
        #expect(begun.selectionGoal == SelectionGoal(month: "2026-10", held: 7, required: 10))
        // One thing asked at a time: the books, then the ratings.
        #expect(begun.needsRatingsMonth == nil)
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-26")],
            discoveries: begun.shownOnHome,
            needsRatingsMonth: begun.needsRatingsMonth,
            selectionGoal: begun.selectionGoal,
            prompt: .kindle,
            today: today
        )
        #expect(items.map(\.id).suffix(2) == ["few-books-2026-10", "prompt-kindle"])
    }

    @Test func noGoalForAnEmptyShelfOrOneThatHoldsEnough() {
        func goal(needed: Int) -> SelectionGoal? {
            MonthlyDiscoveries(
                month: "2026-10", status: .none, suggestions: [], booksNeeded: needed, booksRequired: 10
            ).selectionGoal
        }
        #expect(goal(needed: 10) == nil)
        #expect(goal(needed: 0) == nil)
        #expect(goal(needed: 9)?.held == 1)
    }

    @Test func aMonthAllAnsweredHasNoHeroPage() {
        let done = MonthlyDiscoveries(month: "2026-10", status: .ready, suggestions: [])
        let items = HomeHeroItem.items(
            releases: [],
            discoveries: done.shownOnHome,
            needsRatingsMonth: done.needsRatingsMonth,
            today: today
        )
        #expect(items.isEmpty)
        #expect(done.doneMonth(today: today) == "2026-10")
    }

    /// The reader sees that their books are coming, where they will stand.
    @Test func aSelectionBeingMadeHoldsThePlaceOfTheDiscoveries() {
        func items(_ discoveries: [Suggestion] = [], needsRatings: String? = nil, goal: SelectionGoal? = nil) -> [String] {
            HomeHeroItem.items(
                releases: [release(1, "2026-10-26")],
                discoveries: discoveries,
                popular: Array(AcclaimedBook.previews.prefix(1)),
                needsRatingsMonth: needsRatings,
                selectionGoal: goal,
                arrivingMonth: "2026-10",
                prompt: .kindle,
                today: today
            ).map(\.id)
        }
        let waiting = items()
        // After what came out, before the popular books.
        #expect(waiting.count == 4)
        #expect(waiting[1] == "arriving-2026-10")
        #expect(waiting.last == "prompt-kindle")
        // The books there, or the reason none is chosen: no wait beside them.
        let goal = MonthlyDiscoveries(
            month: "2026-10", status: .none, suggestions: [], booksNeeded: 3, booksRequired: 10
        ).selectionGoal
        #expect(!items(MonthlyDiscoveries.preview.suggestions).contains("arriving-2026-10"))
        #expect(!items(needsRatings: "2026-10").contains("arriving-2026-10"))
        #expect(goal != nil && !items(goal: goal).contains("arriving-2026-10"))
    }

    /// Pages that leave or come in before the one shown must not push the
    /// reader onto its neighbour.
    @Test func aPageShownIsHeldWhenItsPlaceChanges() {
        let waiting = HeroLine(pages: ["release", "arriving", "popular", "prompt"], shown: "popular")
        #expect(HeroLine(pages: ["release", "a", "b", "popular", "prompt"], shown: "popular").shifts(from: waiting))
        #expect(HeroLine(pages: ["release", "popular", "prompt"], shown: "popular").shifts(from: waiting))
        // Nothing moved before it.
        #expect(!HeroLine(pages: ["release", "arriving", "popular"], shown: "popular").shifts(from: waiting))
        // Hidden: the next one slides in.
        #expect(!HeroLine(pages: ["release", "arriving", "prompt"], shown: "prompt").shifts(from: waiting))
        #expect(!HeroLine(pages: ["a", "release"], shown: nil).shifts(from: HeroLine(pages: ["release"])))
    }

    /// A popular book taken brings another one in beside it: neither that one
    /// nor the one it replaces may slide over the page the reader stays on.
    @Test func onlyThePageShownSlidesOut() {
        let pages = AcclaimedBook.previews.prefix(2).map(HomeHeroItem.popular)
        #expect(pages[0].slidesOut(shown: pages[0].id))
        #expect(!pages[1].slidesOut(shown: pages[0].id))
        let wait = HomeHeroItem.arriving("2026-10")
        #expect(!wait.slidesOut(shown: wait.id))
    }

    @Test func onlyTheWaitHasNoButtons() {
        #expect(!HomeHeroItem.arriving("2026-10").hasButtons)
        #expect(HomeHeroItem.prompt(.kindle).hasButtons)
    }

    @Test func aPromptClosesTheLineAndStandsAloneWhenNothingElseDoes() {
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-26")],
            discoveries: MonthlyDiscoveries.preview.suggestions,
            prompt: .kindle,
            today: today
        )
        #expect(items.map(\.id).last == "prompt-kindle")
        let alone = HomeHeroItem.items(releases: [], discoveries: [], prompt: .friends, today: today)
        #expect(alone.map(\.id) == ["prompt-friends"])
    }

    @Test func whatACaptureBringsLeadsWhileItIsNewThenStandsBesideThePrompt() {
        func ids(_ place: CaptureInvitePlace?) -> [HomeHeroItem.ID] {
            HomeHeroItem.items(
                recommendations: [.preview],
                releases: [release(1, "2026-10-26")],
                discoveries: MonthlyDiscoveries.preview.suggestions,
                prompt: .kindle,
                captureInvite: place,
                today: today
            ).map(\.id)
        }
        #expect(ids(.first).first == "prompt-screenshot")
        #expect(ids(.first).last == "prompt-kindle")
        #expect(ids(.last).suffix(2) == ["prompt-screenshot", "prompt-kindle"])
        #expect(!ids(nil).contains("prompt-screenshot"))
    }

    @Test func keepsLastWeekAcrossTheTurnOfTheMonth() {
        let november = Calendar.current.date(from: DateComponents(year: 2026, month: 11, day: 2, hour: 12))!
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-29"), release(2, "2026-10-20")],
            discoveries: [],
            today: november
        )
        #expect(dates(items) == ["2026-10-29"])
    }

    @Test func leavesOutWhatWasSeen() {
        let seen = release(1, "2026-10-27")
        let items = HomeHeroItem.items(
            releases: [seen, release(2, "2026-10-28")],
            discoveries: [],
            seen: [seen.id],
            today: today
        )
        #expect(dates(items) == ["2026-10-28"])
    }

    @Test func discoveriesCloseTheLine() {
        let items = HomeHeroItem.items(
            releases: [release(1, "2026-10-30")],
            discoveries: MonthlyDiscoveries.preview.suggestions,
            today: today
        )
        guard case .release = items.first, case .discovery = items.last else {
            Issue.record("expected the release first and a discovery last")
            return
        }
    }

    @Test(arguments: [
        ("2026-10-28", "Sortie aujourd'hui"),
        ("2026-10-27", "Sortie hier"),
        ("2026-10-26", "Sortie avant-hier"),
        ("2026-10-23", "Sortie cette semaine"),
        ("2026-10-12", "Sortie ce mois-ci"),
        ("2026-10", "Sortie ce mois-ci"),
        ("2026-10-29", "Sort demain"),
    ])
    func saysHowNear(date: String, badge: String) {
        #expect(HomeHeroItem.releaseBadge(date, today: today) == String(localized: String.LocalizationValue(badge)))
    }

    /// Kept in the line by its alert past the turn of the month.
    @Test func namesTheMonthOnceItIsOver() {
        let september = Calendar.current.date(byAdding: .month, value: -1, to: today)!.formatted(.dateTime.month(.wide))
        #expect(HomeHeroItem.releaseBadge("2026-09-30", today: today) == String(localized: "Sortie en \(september)"))
    }

    @Test func namesTheDayWithinTheWeek() {
        let friday = HomeHeroItem.releaseBadge("2026-10-30", today: today)
        let weekday = Calendar.current.date(byAdding: .day, value: 2, to: today)!.formatted(.dateTime.weekday(.wide))
        #expect(friday == String(localized: "Sort \(weekday)"))
    }

    @Test func saysNextPastTheEndOfTheWeek() {
        let tuesday = HomeHeroItem.releaseBadge("2026-11-03", today: today)
        let weekday = Calendar.current.date(byAdding: .day, value: 6, to: today)!.formatted(.dateTime.weekday(.wide))
        #expect(tuesday == String(localized: "Sort \(weekday) prochain"))
    }

    @Test func prefetchesRatingsOnlyForShownPageAndNeighbours() {
        let activeAtStart = (0 ..< 17).filter { HomeHeroItem.shouldPrefetchRating(at: $0, currentIndex: 0) }
        #expect(activeAtStart == [0, 1])

        let activeInMiddle = (0 ..< 17).filter { HomeHeroItem.shouldPrefetchRating(at: $0, currentIndex: 5) }
        #expect(activeInMiddle == [4, 5, 6])
    }

    @Test func communityRatingCacheSharesHitsAbsencesAndInFlightRequests() async throws {
        actor Counter {
            var count = 0
            func increment() -> Int {
                count += 1
                return count
            }
        }
        enum StubError: Error { case offline }

        let cache = CommunityRatingCache<NamedCommunityRatingKey>()
        let rating = CommunityRating(stars: 4.6, count: 3_412, source: .goodreads)
        let heroBook = Book(id: "suggestion-1", title: "Dune", authors: ["Frank Herbert"], format: .book, language: .fr, status: .toRead)
        let detailBook = Book(id: "book-1", title: "Dune", authors: ["Frank Herbert"], format: .book, language: .fr, status: .toRead)
        #expect(NamedCommunityRatingKey(book: heroBook) == NamedCommunityRatingKey(book: detailBook))

        // Concurrent requests share a single loader call, and repeat hits reuse the cache.
        let hitCounter = Counter()
        let key = NamedCommunityRatingKey(book: heroBook)
        let concurrent = try await withThrowingTaskGroup(of: CommunityRating?.self) { group in
            for _ in 0 ..< 8 {
                group.addTask {
                    try await cache.rating(for: key) {
                        _ = await hitCounter.increment()
                        try await Task.sleep(for: .milliseconds(20))
                        return rating
                    }
                }
            }
            var answers: [CommunityRating?] = []
            for try await answer in group { answers.append(answer) }
            return answers
        }
        #expect(concurrent == Array(repeating: rating, count: 8))
        #expect(await hitCounter.count == 1)

        let repeatHit = try await cache.rating(for: NamedCommunityRatingKey(book: detailBook)) {
            _ = await hitCounter.increment()
            return nil
        }
        #expect(repeatHit == rating)
        #expect(await hitCounter.count == 1)

        // Confirmed absence is cached too.
        let missKey = NamedCommunityRatingKey(book: Book(id: "missing", title: "Unknown", authors: [], format: .book, language: .fr, status: .toRead))
        let missCounter = Counter()
        #expect(try await cache.rating(for: missKey) { _ = await missCounter.increment(); return nil } == nil)
        #expect(try await cache.rating(for: missKey) { _ = await missCounter.increment(); return rating } == nil)
        #expect(await missCounter.count == 1)

        // A transient error is never cached, so the next lookup retries.
        let retryKey = NamedCommunityRatingKey(book: Book(id: "retry", title: "Hyperion", authors: ["Dan Simmons"], format: .book, language: .fr, status: .toRead))
        let retryCounter = Counter()
        let failed: Bool
        do {
            _ = try await cache.rating(for: retryKey) {
                _ = await retryCounter.increment()
                throw StubError.offline
            }
            failed = false
        } catch {
            failed = true
        }
        #expect(failed)
        let recovered = try await cache.rating(for: retryKey) {
            _ = await retryCounter.increment()
            return rating
        }
        #expect(recovered == rating)
        #expect(await retryCounter.count == 2)
    }

    @Test func releaseCarriesCommunityRatingAndReleaseKeyOntoBook() {
        let rating = CommunityRating(stars: 4.7, count: 12_340, source: .goodreads)
        var release = Release(
            key: "dune--frank-herbert--book--fr",
            title: "Dune",
            authors: ["Frank Herbert"],
            releaseFormat: .book,
            state: .available
        )
        release.communityRating = rating

        let book = release.book(id: "suggestion-dune")
        #expect(book.communityRating == rating)
        #expect(book.releaseKey == "dune--frank-herbert--book--fr")
    }
}

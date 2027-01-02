import Foundation
import Testing
@testable import Boukin

@MainActor
struct NewsViewModelTests {
    @Test func loadFillsTheFeedAndTheReleases() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)

        await viewModel.loadOnAppear()

        #expect(viewModel.shownEvents.map(\.id) == FeedEvent.previews.map(\.id))
        #expect(viewModel.releases.count == UpcomingRelease.previews.count)
        #expect(viewModel.yearReleases.count == UpcomingRelease.previews.count)
        #expect(viewModel.narratorNews.count == 1)
        #expect(viewModel.isLoading == false)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func failureOverNothingIsShown() async {
        var client = NewsClient.preview
        client.feed = { _, _ in throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)

        await viewModel.loadOnAppear()

        #expect(viewModel.events.isEmpty)
        #expect(viewModel.errorMessage != nil)
        #expect(viewModel.isLoading == false)
    }

    @Test func failureOverRowsKeepsThem() async {
        let fails = Flag()
        var client = NewsClient.preview
        client.feed = { after, limit in
            if fails.isOn { throw Boom() }
            return CursorPage(FeedEvent.previews, limit: limit, after: after, cursor: \.id)
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        fails.isOn = true

        await viewModel.load()

        #expect(viewModel.events.count == FeedEvent.previews.count)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func pagesAppendByCursorWithoutRepeats() async {
        var client = NewsClient.preview
        client.feed = { after, _ in
            CursorPage(FeedEvent.previews, limit: 2, after: after, cursor: \.id)
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        #expect(viewModel.events.count == 2)
        #expect(viewModel.hasMore)

        await viewModel.loadMore()

        #expect(viewModel.events.map(\.id) == FeedEvent.previews.map(\.id))
        #expect(viewModel.hasMore == false)
    }

    @Test func aFailedPageIsRetryableAndKeepsTheRows() async {
        let fails = Flag()
        var client = NewsClient.preview
        client.feed = { after, _ in
            if after != nil, fails.isOn { throw Boom() }
            return CursorPage(FeedEvent.previews, limit: 2, after: after, cursor: \.id)
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        fails.isOn = true

        await viewModel.loadMore()

        #expect(viewModel.pageFailed)
        #expect(viewModel.events.count == 2)
        fails.isOn = false
        await viewModel.loadMore()
        #expect(viewModel.pageFailed == false)
        #expect(viewModel.events.count == FeedEvent.previews.count)
    }

    @Test func aFormatPillNarrowsTheFeedButKeepsTheOtherPills() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        await viewModel.load()
        let pills = viewModel.pillFormats()

        viewModel.format = .manga

        #expect(viewModel.feedSections().flatMap(\.items).allSatisfy { $0.format == .manga })
        #expect(viewModel.shownEvents.count == FeedEvent.previews.count)
        #expect(viewModel.pillFormats() == pills)
    }

    @Test func narratorNewsFailingLeavesTheRestOfThePage() async {
        var client = NewsClient.preview
        client.narratorNews = { throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.narratorNews.isEmpty)
        #expect(viewModel.events.count == FeedEvent.previews.count)
    }

    /// The opening is one request for every section, none asked alone.
    @Test func openingIsOneComposedRequest() async {
        var client = NewsClient.preview
        client.feed = { _, _ in throw Boom() }
        client.narratorNews = { throw Boom() }
        client.opening = { limit in
            NewsOpening(
                feed: CursorPage(FeedEvent.previews, limit: limit, after: nil, cursor: \.id),
                liked: FeedEvent.likedPreviews,
                upcoming: UpcomingRelease.previews,
                yearReleases: UpcomingRelease.previews,
                narratorNews: [.preview],
                awards: AwardSection.previews,
                readersChoice: AwardWinner.readersChoicePreviews,
                discoveries: MonthlyDiscoveries.preview.suggestions,
                missingFavorites: .preview
            )
        }
        let viewModel = NewsViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.events.count == FeedEvent.previews.count)
        #expect(viewModel.liked == FeedEvent.likedPreviews)
        #expect(viewModel.narratorNews.count == 1)
        #expect(viewModel.missingFavorites == .preview)
        #expect(viewModel.readersChoice == AwardWinner.readersChoicePreviews)
        #expect(viewModel.errorMessage == nil)
    }

    /// A client whose server offers the authors until one has a heart.
    private func offering(hearted: Flag, _ calls: Calls = Calls()) -> NewsClient {
        var client = NewsClient.preview
        client.missingFavorites = {
            var missing = MissingFavorites.preview
            if hearted.isOn { missing.authors = PeopleToHeart() }
            return missing
        }
        client.heart = { person, isHearted in
            calls.record("\(person.key) \(isHearted)")
            hearted.isOn = isHearted
        }
        return client
    }

    /// Hearted on the author's own page, elsewhere in the app.
    @Test func offerGoesOnceAHeartIsGivenElsewhere() async {
        let hearted = Flag()
        let viewModel = NewsViewModel(client: offering(hearted: hearted), caching: false)
        await viewModel.load()
        #expect(viewModel.missingFavorites == .preview)

        hearted.isOn = true
        await viewModel.load()
        #expect(viewModel.missingFavorites.authors.people.isEmpty)
        #expect(viewModel.missingFavorites.narrators == MissingFavorites.preview.narrators)
    }

    /// The first heart leaves the server nobody to offer: the card stays, to
    /// heart another, and goes on the next visit.
    @Test func cardHeartedFromStaysUntilTheNextVisit() async {
        let hearted = Flag()
        let viewModel = NewsViewModel(client: offering(hearted: hearted), caching: false)
        await viewModel.loadOnAppear()
        let author = MissingFavorites.preview.authors.people[0]

        await viewModel.heart(author, true)
        await viewModel.load()
        #expect(viewModel.missingFavorites == .preview)
        #expect(viewModel.hearted == [author.id])

        await viewModel.loadOnAppear()
        #expect(viewModel.missingFavorites.authors.people.isEmpty)
        #expect(viewModel.missingFavorites.narrators == MissingFavorites.preview.narrators)
        #expect(viewModel.hearted.isEmpty)
    }

    /// Every heart taken back, the card is still there on the next visit.
    @Test func cardStaysOnceItsHeartIsTakenBack() async {
        let calls = Calls()
        let viewModel = NewsViewModel(client: offering(hearted: Flag(), calls), caching: false)
        await viewModel.loadOnAppear()
        let author = MissingFavorites.preview.authors.people[0]

        await viewModel.heart(author, true)
        await viewModel.heart(author, false)
        await viewModel.loadOnAppear()

        #expect(calls.all == ["\(author.key) true", "\(author.key) false"])
        #expect(viewModel.missingFavorites == .preview)
    }

    /// Drawn before the server answers, taken back once it refuses.
    @Test func refusedHeartIsTakenBack() async {
        let answers = Flag()
        var client = offering(hearted: Flag())
        client.heart = { _, _ in
            while !answers.isOn { try? await Task.sleep(for: .milliseconds(5)) }
            throw Boom()
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        let author = MissingFavorites.preview.authors.people[0]

        async let write: Void = viewModel.heart(author, true)
        await eventually { viewModel.hearted == [author.id] }
        #expect(viewModel.hearted == [author.id])
        answers.isOn = true
        await write

        #expect(viewModel.hearted.isEmpty)
        #expect(viewModel.missingFavorites == .preview)
    }

    /// Two quick taps, both refused: no heart was ever kept.
    @Test func twoRefusedTapsLeaveNoHeart() async {
        let answers = Flag()
        let calls = Calls()
        var client = offering(hearted: Flag())
        client.heart = { _, isHearted in
            calls.record("\(isHearted)")
            while !answers.isOn { try? await Task.sleep(for: .milliseconds(5)) }
            throw Boom()
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        let author = MissingFavorites.preview.authors.people[0]

        async let first: Void = viewModel.heart(author, true)
        await eventually { calls.all == ["true"] }
        async let second: Void = viewModel.heart(author, false)
        await eventually { viewModel.hearted.isEmpty }
        // The second waits for the first to land.
        #expect(calls.all == ["true"])
        answers.isOn = true
        _ = await (first, second)

        #expect(calls.all == ["true", "false"])
        #expect(viewModel.hearted.isEmpty)
    }

    /// Refused once the reader came back: the server still offers the card.
    @Test func heartRefusedAfterTheNextVisitKeepsTheCard() async {
        let answers = Flag()
        var client = offering(hearted: Flag())
        client.heart = { _, _ in
            while !answers.isOn { try? await Task.sleep(for: .milliseconds(5)) }
            throw Boom()
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.loadOnAppear()
        let author = MissingFavorites.preview.authors.people[0]

        async let write: Void = viewModel.heart(author, true)
        await eventually { !viewModel.hearted.isEmpty }
        await viewModel.loadOnAppear()
        answers.isOn = true
        await write

        #expect(viewModel.missingFavorites == .preview)
        #expect(viewModel.hearted.isEmpty)
    }

    /// Its heart taken back, the card follows the server again within the
    /// visit: a heart given on an author's page brings the news.
    @Test func cardWithNoHeartLeftFollowsTheServer() async {
        let hearted = Flag()
        let viewModel = NewsViewModel(client: offering(hearted: hearted), caching: false)
        await viewModel.loadOnAppear()
        let author = MissingFavorites.preview.authors.people[0]
        await viewModel.heart(author, true)
        await viewModel.heart(author, false)

        hearted.isOn = true
        await viewModel.load()
        #expect(viewModel.missingFavorites.authors.people.isEmpty)
    }

    /// A field in error in the composed request: each section is asked alone,
    /// and only the one that fails keeps what it showed.
    @Test func composedFieldInErrorAsksEachSectionAlone() async {
        var client = NewsClient.preview
        client.opening = { _ in throw APIError.graphQL(messages: ["narratorNews failed"]) }
        client.narratorNews = { throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.narratorNews.isEmpty)
        #expect(viewModel.events.count == FeedEvent.previews.count)
        #expect(viewModel.liked == FeedEvent.likedPreviews)
        #expect(viewModel.releases.count == UpcomingRelease.previews.count)
        #expect(viewModel.readersChoice == AwardWinner.readersChoicePreviews)
    }

    @Test func aBookTheReadersCrownedTwiceNamesItsPrizeOnceAndBothCategories() {
        let twice = AwardWinner.readersChoicePreviews[2]
        #expect(twice.mentions.count == 2)
        #expect(twice.mentionsLine == "Goodreads 2026")
        #expect(twice.awardsLine == "Goodreads Choice Awards 2026")
        #expect(twice.categoriesLine == twice.mentions.compactMap { $0.category?.name }.joined(separator: " · "))
        #expect(twice.awaitedDraft.coverURL == twice.coverURL)
    }

    @Test func takingABookGreysItOutAtOnce() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        await viewModel.load()
        let event = viewModel.shownEvents.first { !$0.inLibrary }
        #expect(event != nil)

        await viewModel.add(event!, .toRead, as: .book)

        #expect(viewModel.shownEvents.first { $0.id == event!.id }?.inLibrary == true)
    }

    @Test func aFailedAwaitTakesTheMarkBack() async {
        var client = NewsClient.preview
        client.awaitFriendBook = { _, _, _ in throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        let event = viewModel.shownEvents[0]

        await viewModel.awaitEdition(event, .audiobook)

        #expect(!viewModel.awaited.contains(event.bookId))
    }

    @Test func wishingAReleaseMarksItsRow() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        let item = ReleasedItem.narrator(.preview, day: .now)

        await viewModel.wish(item)

        #expect(viewModel.wished.contains(item.id))
    }

    @Test func aSecondTapTakesTheWishBack() async {
        let removed = Calls()
        var client = NewsClient.preview
        client.wishReleased = { _ in "wish-1" }
        client.removeWish = { removed.record($0) }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.upcoming(UpcomingRelease.authorPreview)

        await viewModel.wish(card)
        #expect(viewModel.wished.contains(card.key))

        await viewModel.unwish(card)
        #expect(!viewModel.wished.contains(card.key))
        #expect(removed.all == ["wish-1"])
    }

    @Test func wishingAnUpcomingReleaseHonoursTheChosenFormat() async {
        let formats = Calls()
        var client = NewsClient.preview
        client.wishReleased = { draft in
            formats.record(draft.format.rawValue)
            return "wish-audio"
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.upcoming(UpcomingRelease.authorPreview)

        await viewModel.wish(card, as: .audiobook)

        #expect(formats.all == [BookFormat.audiobook.rawValue])
        #expect(viewModel.wished.contains(card.key))
    }

    @Test func aRefusedWishTurnsTheButtonBack() async {
        var client = NewsClient.preview
        client.wishReleased = { _ in throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.upcoming(UpcomingRelease.authorPreview)

        await viewModel.wish(card)

        #expect(!viewModel.wished.contains(card.key))
    }

    @Test func anAwaitedEditionLeavesTheWishListOnASecondTap() async {
        let stopped = Calls()
        var client = NewsClient.preview
        client.stopAwaiting = { stopped.record($0) }
        let viewModel = NewsViewModel(client: client, caching: false)
        let release = UpcomingRelease.releasedPreviews[1]
        let item = NewsShelfItem(card: .upcoming(release), caption: "")
        #expect(viewModel.wished.isWished(item))

        await viewModel.unwish(item.card)

        #expect(!viewModel.wished.isWished(item))
        #expect(stopped.all == ["projet-derniere-chance"])
    }

    /// « Ne pas partager » ticked in a card's "+ Ajouter": hidden by the
    /// first write.
    @Test func aCardTakenWithoutSharingIsAddedHidden() async {
        let sent = Calls()
        var client = NewsClient.preview
        client.addReleased = { draft in
            sent.record("\(draft.status) \(draft.hidden)")
            return "book-1"
        }
        let viewModel = NewsViewModel(client: client, caching: false)

        await viewModel.add(.suggestion(.preview), .read, as: .book, hidden: true)
        await viewModel.add(.award(.preview), .toRead, as: .book, hidden: false)

        #expect(sent.all == ["read true", "toRead false"])
    }

    /// Every kind of card carries the tick, the friend's book through its own
    /// call.
    @Test func everyKindOfCardTakenWithoutSharingIsAddedHidden() async {
        let sent = Calls()
        var client = NewsClient.preview
        client.addReleased = { draft in
            sent.record("released \(draft.hidden)")
            return "book-1"
        }
        client.addFriendBook = { _, _, _, _, hidden in
            sent.record("friend \(hidden)")
            return "book-2"
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        let release = UpcomingRelease.previews[0]

        await viewModel.add(.friend(FriendMove(lead: FeedEvent.previews[0], others: [])), .toRead, as: .book, hidden: true)
        await viewModel.add(.released(.release(release, day: .now)), .toRead, as: .book, hidden: true)
        await viewModel.add(.upcoming(UpcomingRelease.previews[1]), .toRead, as: .book, hidden: true)
        await viewModel.add(.acclaimed(AcclaimedBook.previews[0]), .read, as: .book, hidden: true)

        #expect(sent.all == ["friend true", "released true", "released true", "released true"])
    }

    @Test func aCardsAddSaysWhatItDidAndASecondTapTakesItBack() async {
        let deleted = Calls()
        var client = NewsClient.preview
        client.addReleased = { _ in "book-1" }
        client.deleteBook = { deleted.record($0) }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.add(card, .toRead, as: .audiobook, hidden: false)
        #expect(viewModel.wished.state(of: card, isWished: false) == .toRead(isAudio: true))

        await viewModel.undo(card, isWished: false)
        #expect(viewModel.wished.state(of: card, isWished: false) == nil)
        #expect(deleted.all == ["book-1"])
    }

    @Test func aCardToldKnownSaysSoAndASecondTapForgetsIt() async {
        let calls = Calls()
        var client = NewsClient.preview
        client.addReleased = { _ in
            calls.record("add")
            return "book-1"
        }
        client.tellKnown = { story, known in
            calls.record("known \(story.title) \(known.how)")
            return "key"
        }
        client.forgetKnown = { calls.record("forget \($0)") }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.know(card, KnownAs(how: .watched, liked: false))
        #expect(viewModel.wished.state(of: card, isWished: false) == .known(.watched))

        await viewModel.undo(card, isWished: false)
        #expect(viewModel.wished.state(of: card, isWished: false) == nil)
        #expect(calls.all == ["known \(Suggestion.preview.title) watched", "forget key"])
    }

    @Test func aStoryRefusedGoesBackToAdd() async {
        var client = NewsClient.preview
        client.tellKnown = { _, _ in throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.know(card, KnownAs(how: .read))

        #expect(viewModel.wished.state(of: card, isWished: false) == nil)
        #expect(viewModel.wished.refusals(of: card) == 1)
    }

    @Test func aCardNotTakenBackInTimeLeavesAndReturnsWhenItsPageSaysSo() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.dismiss(card)
        viewModel.setHidden(true, card)
        #expect(viewModel.dismissed.contains(card.key))
        #expect(!viewModel.wished.isTurnedDown(card))

        viewModel.setHidden(false, card)
        #expect(!viewModel.dismissed.contains(card.key))
    }

    @Test func aCardWhoseBookWasTakenLeavesForGood() async {
        let suite = "news-taken-\(UUID().uuidString)"
        let store = SeenReleases(key: "news-taken-cards", defaults: { UserDefaults(suiteName: suite)! })
        let viewModel = NewsViewModel(client: .preview, caching: false, leftStore: store)
        let card = NewsCard.friend(FriendMove(lead: FeedEvent.previews[0], others: []))

        await viewModel.wish(card)
        #expect(viewModel.wished.isTakenHere(card))
        #expect(!viewModel.dismissed.contains(card.key))

        viewModel.setHidden(true, card)
        #expect(viewModel.dismissed.contains(card.key))
        #expect(!viewModel.wished.isTakenHere(card))

        let nextLaunch = NewsViewModel(client: .preview, caching: false, leftStore: store)
        #expect(nextLaunch.dismissed.contains(card.key))
    }

    @Test func aCardWhoseBookWasTakenLeavesOnTheNextVisit() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.wish(card)
        await viewModel.loadOnAppear()

        #expect(viewModel.dismissed.contains(card.key))
    }

    @Test func aCardWhosePageIsPutAwayStaysTakenOnTheNextVisit() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.wish(card)
        await viewModel.loadOnAppear(but: { $0 == card.key })

        #expect(viewModel.wished.isTakenHere(card))
        #expect(!viewModel.dismissed.contains(card.key))
    }

    /// A quick server: the list asked again, without the book, answers while
    /// the menu still folds over its button.
    @Test func aCardStaysThroughAReloadThatAnswersBeforeItsChoiceIsSaid() async {
        let liked = FeedEvent.likedPreviews
        let isTaken = Flag()
        var client = NewsClient.preview
        client.opening = nil
        client.friendsLiked = { isTaken.isOn ? [] : liked }
        client.wishFriendBook = { _, _, _ in
            isTaken.isOn = true
            return "wish"
        }
        let viewModel = NewsViewModel(client: client, caching: false)
        await viewModel.load()
        let card = NewsCard.friend(FriendMove(lead: liked[0], others: []))

        let wish = Task { await viewModel.wish(card) }
        await eventually { isTaken.isOn }
        await viewModel.load()
        #expect(viewModel.liked.map(\.bookId) == [liked[0].bookId])

        await wish.value
        #expect(viewModel.wished.isTakenHere(card))
    }

    @Test func aWishRefusedAfterItsCardLeftBringsItBack() async {
        // The server answers when told to: a delay would race a loaded machine.
        let (answers, answer) = AsyncStream<Void>.makeStream()
        var client = NewsClient.preview
        client.wishFriendBook = { _, _, _ in
            for await _ in answers { break }
            throw Boom()
        }
        let suite = "news-refused-\(UUID().uuidString)"
        let store = SeenReleases(key: "news-taken-cards", defaults: { UserDefaults(suiteName: suite)! })
        let viewModel = NewsViewModel(client: client, caching: false, leftStore: store)
        let card = NewsCard.friend(FriendMove(lead: FeedEvent.previews[0], others: []))

        let wish = Task { await viewModel.wish(card) }
        await eventually { viewModel.wished.isTakenHere(card) }
        viewModel.setHidden(true, card)
        #expect(store.all == [card.key])
        answer.yield()
        await wish.value

        #expect(!viewModel.dismissed.contains(card.key))
        #expect(store.all.isEmpty)
        #expect(viewModel.wished.refusals(of: card) == 1)
    }

    /// The undo is said before the server answers, so the card's time cannot
    /// run out meanwhile.
    @Test func anAddTakenBackIsSaidAtOnceAndUndoneOnceTheServerHasIt() async {
        let calls = Calls()
        let answered = Flag()
        var client = NewsClient.preview
        client.addReleased = { _ in
            while !answered.isOn { try await Task.sleep(for: .milliseconds(10)) }
            calls.record("add")
            return "book-1"
        }
        client.deleteBook = { calls.record($0) }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.suggestion(.preview)

        let add = Task { await viewModel.add(card, .toRead, as: .book, hidden: false) }
        await eventually { viewModel.wished.isTakenHere(card) }
        let undo = Task { await viewModel.undo(card, isWished: false) }
        await eventually { !viewModel.wished.isTakenHere(card) }
        #expect(calls.all.isEmpty)

        answered.isOn = true
        await add.value
        await undo.value

        #expect(calls.all == ["add", "book-1"])
        #expect(!viewModel.wished.isTakenHere(card))
        #expect(!viewModel.dismissed.contains(card.key))
    }

    @Test func aCardRefusedAfterItLeftComesBack() async {
        var client = NewsClient.preview
        client.dismissSuggestion = { _ in throw Boom() }
        let viewModel = NewsViewModel(client: client, caching: false)
        let card = NewsCard.suggestion(.preview)

        viewModel.setHidden(true, card)
        await viewModel.dismiss(card)

        #expect(!viewModel.dismissed.contains(card.key))
        #expect(!viewModel.wished.isTurnedDown(card))
    }

    @Test func aCardTurnedDownStaysGreyUntilThePageComesBack() async {
        let viewModel = NewsViewModel(client: .preview, caching: false)
        let card = NewsCard.suggestion(.preview)

        await viewModel.dismiss(card)
        #expect(viewModel.wished.isTurnedDown(card))
        #expect(!viewModel.dismissed.contains(card.key))

        await viewModel.reconsider(card)
        #expect(!viewModel.wished.isTurnedDown(card))

        await viewModel.dismiss(card)
        await viewModel.loadOnAppear()
        #expect(viewModel.dismissed.contains(card.key))
        #expect(!viewModel.wished.isTurnedDown(card))
    }
}

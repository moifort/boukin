import Foundation
import Observation
import SwiftUI

/// The Actualités tab's state: the friends' moves page by page and the
/// releases the one feed and "À venir" are laid from, the pill and the friend
/// that narrow them. The tab opens on what it last showed: a `SnapshotCache`
/// hands it back from disk before a byte is asked of the network, and the
/// answer slides in over it.
@MainActor @Observable
final class NewsViewModel {
    /// The page size of the feed: a few screens of rows.
    static let pageSize = 20

    private let client: NewsClient
    private let defaults: UserDefaults?
    private var generation = 0

    private(set) var events: [FeedEvent] = []
    /// « Ils ont aimé », in the server's order.
    private(set) var liked: [FeedEvent] = []
    /// Another page of moves exists on the server.
    private var moreOnServer = false
    private var cursor: String?
    private(set) var releases: [UpcomingRelease] = []
    private(set) var yearReleases: [UpcomingRelease] = []
    /// The wish list rail, in the server's order.
    private(set) var wishlistReleases: [UpcomingRelease] = []
    private(set) var narratorNews: [NarratorNews] = []
    /// The prizes' winners and the month's discoveries, for Découvrir's
    /// "Prix littéraires" and "Sorties et découvertes".
    private(set) var awardSections: [AwardSection] = []
    /// What Goodreads' readers voted for.
    private(set) var readersChoice: [AwardWinner] = []
    private(set) var suggestions: [Suggestion] = []
    /// « Populaires », in the server's order.
    private(set) var acclaimed: [AcclaimedBook] = []
    /// Whom to heart, while no author, or no narrator, has one.
    private(set) var missingFavorites = MissingFavorites.none
    /// The people hearted from those cards on this visit, by id.
    private(set) var hearted: Set<String> = []
    /// The cards touched on this visit. The first heart given, the server has
    /// nobody left to offer: the card stays all the same until the next visit,
    /// so the reader can heart several.
    private var heldCards: Set<PersonToHeart.Kind> = []
    /// The last heart sent for each person: the next one waits for it, so two
    /// quick taps land in their order.
    private var heartWrites: [String: Task<Void, Never>] = [:]
    /// The hearts the server took on this visit, by person id.
    private var heartsKept: Set<String> = []
    /// The cards whose book was turned down and not taken back in time, or
    /// taken on a visit now over: gone from the page.
    private(set) var dismissed: Set<String> = []
    private(set) var isLoading = false
    private(set) var isLoadingMore = false
    private(set) var hasLoaded = false
    private(set) var errorMessage: String?
    private(set) var pageFailed = false
    /// Books the reader just took, greyed out at once: a friend's by its book
    /// id, a release by its row id.
    private(set) var taken: Set<String> = []
    /// Rows whose book the reader just wished for or awaited, by the same
    /// keys, and the awaited editions just taken off the wish list.
    private(set) var wished = NewsWishes()
    /// What a card's "+ Ajouter" made of its book on the server.
    private enum Made {
        case wish(String)
        case book(String)
        case edition(String)
        /// A story told known, by the key that forgets it.
        case known(String)
    }
    /// By the card's key: its capsule pressed takes it back.
    private var made: [String: Made] = [:]
    /// The cards whose choice is on its way while their menu folds, not said
    /// yet: the reload the write sets off may answer first, and keeps them.
    private(set) var choosing: Set<String> = []
    private let writes = WriteQueue()
    /// The cards of a friend's book, a release or a prize that left once taken,
    /// kept on the device: the server goes on telling them, as news, while it
    /// drops a discovery or a popular book by itself.
    private let leftStore: SeenReleases?
    private(set) var awaited: Set<String> = []

    /// The pill chosen; nil is "Tout".
    var format: BookFormat?
    /// The friend picked among the stories; nil is everyone.
    var friendId: String?
    /// When the reader last opened Actualités: the lit rings count from it.
    private(set) var friendsSeenAt: Date?
    /// The rings stay as they were when the tab opened, rather than going out
    /// under the reader's eyes.
    private var ringsSeenAt: Date?

    private static let friendsSeenKey = "news.friendsSeenAt"

    /// What the tab opens on: the feed's first page and everything around it.
    private struct Snapshot: Codable {
        let events: [FeedEvent]
        var liked: [FeedEvent] = []
        let releases: [UpcomingRelease]
        let yearReleases: [UpcomingRelease]
        let narratorNews: [NarratorNews]
        var awardSections: [AwardSection] = []
        var readersChoice: [AwardWinner] = []
        var suggestions: [Suggestion] = []
        var wishlistReleases: [UpcomingRelease] = []
        var acclaimed: [AcclaimedBook] = []
        var missingFavorites = MissingFavorites.none
    }

    /// The last news on disk. Bump the version whenever one of these types
    /// changes shape.
    private let cache: SnapshotCache<Snapshot>?

    /// - Parameter caching: off in tests, which must neither read nor leave
    ///   a snapshot on disk, nor the day Amis was last opened.
    init(client: NewsClient, caching: Bool = true, leftStore: SeenReleases? = nil) {
        self.client = client
        defaults = caching ? .standard : nil
        cache = caching ? SnapshotCache<Snapshot>("news", version: 10) : nil
        self.leftStore = leftStore ?? (caching ? SeenReleases.takenCards : nil)
        dismissed = self.leftStore?.all ?? []
        friendsSeenAt = defaults?.object(forKey: Self.friendsSeenKey) as? Date
        ringsSeenAt = friendsSeenAt
        if let snapshot = cache?.read() {
            events = snapshot.events
            liked = snapshot.liked
            releases = snapshot.releases
            yearReleases = snapshot.yearReleases
            narratorNews = snapshot.narratorNews
            awardSections = snapshot.awardSections
            readersChoice = snapshot.readersChoice
            suggestions = snapshot.suggestions
            wishlistReleases = snapshot.wishlistReleases
            acclaimed = snapshot.acclaimed
            missingFavorites = snapshot.missingFavorites
        }
    }

    /// The Découvrir page: the week's agenda, what each day brought, the days
    /// to come.
    func agenda(now: Date = .now) -> NewsAgenda {
        NewsAgenda(
            released: NewsFeedLayout.released(releases: yearReleases, narrator: narratorNews, format: nil, now: now),
            events: shownEvents,
            liked: liked,
            upcoming: calendar(now: now).dated,
            announced: releases,
            wishlist: wishlistReleases,
            suggestions: suggestions,
            awards: awardSections,
            readersChoice: readersChoice,
            acclaimed: acclaimed,
            dismissed: dismissed,
            now: now
        )
    }

    // MARK: - Reading

    /// Every move, the books just taken marked as held.
    var shownEvents: [FeedEvent] {
        events.map { event in
            var shown = event
            if taken.contains(event.bookId) { shown.inLibrary = true }
            return shown
        }
    }

    func released(now: Date = .now) -> [ReleasedItem] {
        NewsFeedLayout.released(releases: yearReleases, narrator: narratorNews, format: format, now: now)
    }

    /// The one feed: releases and friends' moves of the last thirty days.
    func feedSections(now: Date = .now) -> [NewsFeedSection] {
        NewsFeedLayout.feedSections(
            released: released(now: now), events: shownEvents, format: format, friendId: friendId, now: now
        )
    }

    /// The pills over the feed: the formats its unnarrowed lines are in.
    func pillFormats(now: Date = .now) -> [BookFormat] {
        let everything = NewsFeedLayout.feedSections(
            released: NewsFeedLayout.released(releases: yearReleases, narrator: narratorNews, format: nil, now: now),
            events: shownEvents, format: nil, friendId: friendId, now: now
        )
        return NewsFeedLayout.pillFormats(in: everything, selected: format)
    }

    /// Everything announced, whatever the pill: the rail sits above the pills,
    /// and the full list has its own.
    func calendar(now: Date = .now) -> ReleaseCalendar {
        ReleaseCalendar(releases: releases, now: now)
    }

    /// More moves to fetch while the oldest loaded still falls in the feed's
    /// thirty days.
    var hasMore: Bool {
        guard moreOnServer, let oldest = events.map(\.at).min() else { return false }
        let since = Calendar.current.date(byAdding: .day, value: -NewsFeedLayout.releasedDays, to: .now) ?? .now
        return oldest >= since
    }

    var stories: [FriendStory] {
        NewsFeedLayout.stories(events: events, seenAt: ringsSeenAt)
    }

    // MARK: - Loading

    /// Each visit lights the rings of who moved since the last one, and lets
    /// the cards turned down or taken on the last one go.
    func loadOnAppear(but isOpen: (String) -> Bool = { _ in false }) async {
        markFriendsSeen()
        if !wished.turnedDown.isEmpty {
            dismissed.formUnion(wished.turnedDown)
            wished.forgetTurnedDown()
        }
        leaveTaken(but: isOpen)
        // The cards touched on the last visit go, and the server is asked
        // whether their news, or they again, take the place.
        let hadCards = !heldCards.isEmpty
        if hadCards {
            missingFavorites = stillMissing
            heldCards = []
            hearted = []
            heartsKept = []
        }
        guard !hasLoaded || hadCards else { return }
        await load()
    }

    /// The first page and the releases, asked together. Over rows already on
    /// screen a failure says nothing.
    func load() async {
        generation += 1
        let token = generation
        isLoading = !hasLoaded
        isLoadingMore = false
        defer { if token == generation { isLoading = false } }
        let (first, favourites, dated, voices, year, winners, voted, discoveries, wishlist, charts, missing) = await fetchOpening()
        guard token == generation else { return }
        // Over news already on screen, what changed slides into place rather
        // than the whole page redrawing at once.
        let isFilled = !events.isEmpty || !releases.isEmpty || !yearReleases.isEmpty || !missingFavorites.isEmpty
        withAnimation(isFilled ? .smooth : nil) {
            if case let .success(first) = first {
                events = first.items
                cursor = first.endCursor
                moreOnServer = first.hasMore
                errorMessage = nil
            }
            // A card whose book was just taken or turned down keeps its place
            // while the page is open, though the server no longer offers the
            // book.
            let taken = wished.takenHere.union(wished.turnedDown).union(choosing)
            if case let .success(favourites) = favourites {
                liked = favourites.keeping(liked.filter { taken.contains($0.bookId) }, asIn: liked)
            }
            if case let .success(dated) = dated {
                releases = dated.keeping(releases.filter { taken.contains(NewsCard.upcoming($0).key) }, asIn: releases)
            }
            if case let .success(voices) = voices {
                let held = narratorNews.filter { taken.contains(ReleasedItem.narrator($0, day: .now).id) }
                narratorNews = voices.keeping(held, asIn: narratorNews)
            }
            if case let .success(year) = year {
                let held = yearReleases.filter { taken.contains(ReleasedItem.release($0, day: .now).id) }
                yearReleases = year.keeping(held, asIn: yearReleases)
            }
            if case let .success(winners) = winners { awardSections = keepingTaken(winners, taken) }
            if case let .success(voted) = voted {
                let held = readersChoice.filter { taken.contains(NewsCard.award($0).key) }
                readersChoice = voted.keeping(held, asIn: readersChoice)
            }
            if case let .success(discoveries) = discoveries {
                let held = suggestions.filter { taken.contains(NewsCard.suggestion($0).key) }
                suggestions = discoveries.keeping(held, asIn: suggestions)
            }
            if case let .success(wishlist) = wishlist { wishlistReleases = wishlist }
            if case let .success(charts) = charts {
                acclaimed = charts.keeping(acclaimed.filter { taken.contains(NewsCard.acclaimed($0).key) }, asIn: acclaimed)
            }
            if case let .success(missing) = missing {
                var shown = missing
                for kind in heldCards { shown[kind] = missingFavorites[kind] }
                missingFavorites = shown
            }
        }
        if case let .failure(error) = winners, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = voted, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = discoveries, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = first, !isCancellation(error) {
            let message = reportError(error)
            if events.isEmpty { errorMessage = message }
        }
        if case let .failure(error) = favourites, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = dated, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = year, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = wishlist, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = charts, !isCancellation(error) { reportError(error) }
        if case let .failure(error) = missing, !isCancellation(error) { reportError(error) }
        hasLoaded = true
        if case .success = first { saveSnapshot() }
    }

    private func keepingTaken(_ found: [AwardSection], _ taken: Set<String>) -> [AwardSection] {
        found.map { section in
            guard let shown = awardSections.first(where: { $0.id == section.id })?.winners else { return section }
            let held = shown.filter { taken.contains(NewsCard.award($0).key) }
            return AwardSection(genre: section.genre, winners: section.winners.keeping(held, asIn: shown))
        }
    }

    func loadMore() async {
        guard hasMore, !isLoadingMore, let cursor else { return }
        isLoadingMore = true
        pageFailed = false
        let token = generation
        defer { if token == generation { isLoadingMore = false } }
        do {
            let page = try await client.feed(cursor, Self.pageSize)
            guard token == generation else { return }
            let known = Set(events.map(\.id))
            events += page.items.filter { !known.contains($0.id) }
            self.cursor = page.endCursor
            moreOnServer = page.hasMore
        } catch {
            guard token == generation, !isCancellation(error) else { return }
            pageFailed = true
            reportError(error)
        }
    }

    /// Reached a row near the end of what is loaded.
    func prefetchIfNeeded(for id: String) async {
        let ids = events.map(\.id)
        guard let index = ids.firstIndex(of: id), index >= ids.count - 8 else { return }
        await loadMore()
    }

    // MARK: - Actions

    /// The rings keep what they showed until the next visit.
    private func markFriendsSeen(now: Date = .now) {
        ringsSeenAt = friendsSeenAt
        friendsSeenAt = now
        defaults?.set(now, forKey: Self.friendsSeenKey)
    }

    // A friend's book, from the "…" of its row.

    func add(_ event: FeedEvent, _ status: CopiedStatus, as format: BookFormat) async {
        if await perform({ _ = try await client.addFriendBook(event.friendId, event.bookId, status, format, false) }) {
            taken.insert(event.bookId)
            wished.take(event.bookId)
        }
    }

    func wish(_ event: FeedEvent, as format: ReleaseFormat = .book) async {
        await wish(key: event.bookId) { try await $0.wishFriendBook(event.friendId, event.bookId, format) }
    }

    /// Shown awaited at once: the server looks the edition up on the web behind.
    func awaitEdition(_ event: FeedEvent, _ format: ReleaseFormat) async {
        awaited.insert(event.bookId)
        if !(await perform({ _ = try await client.awaitFriendBook(event.friendId, event.bookId, format) })) {
            awaited.remove(event.bookId)
        }
    }

    // A book out lately, from the "…" of its row in "Sorti".

    func add(_ item: ReleasedItem, _ status: CopiedStatus, as format: BookFormat) async {
        var draft = item.draft
        draft.format = format
        draft.media = format == .audiobook ? [] : [.print]
        draft.status = status == .read ? .read : .toRead
        if await perform({ _ = try await client.addReleased(draft) }) {
            taken.insert(item.id)
            wished.take(item.id)
        }
    }

    func wish(_ item: ReleasedItem, as format: ReleaseFormat? = nil) async {
        let draft = format.map { item.draft.wished(as: $0) } ?? item.draft
        await wish(key: item.id) { try await $0.wishReleased(draft) }
    }

    private func wish(key: String, _ write: @escaping (NewsClient) async throws -> String) async {
        let client = client
        await take(key, as: .wished) { .wish(try await write(client)) }
    }

    /// The choice said at once, once the menu has folded, and sent behind; back
    /// if the server refused. What it made is kept for a second tap.
    private func take(_ key: String, as state: TakenState, _ write: @escaping () async throws -> Made) async {
        choosing.insert(key)
        let sent = writes.send(key) { [self] in
            await perform { made[key] = try await write() }
        }
        try? await Task.sleep(for: .addMenuFold)
        withAnimation(.snappy) { wished.did(state, key) }
        choosing.remove(key)
        guard await writes.isRefused(sent, key) else { return }
        withAnimation(.smooth) {
            wished.takeBack(key)
            wished.refuse(key)
            // Refused after the card had left: it comes back.
            bringBack(key)
        }
    }

    /// The choice taken back at once, and undone on the server once it has it;
    /// said again if the server refused.
    private func takeBack(_ key: String, _ state: TakenState) async {
        withAnimation(.snappy) {
            wished.takeBack(key)
            bringBack(key)
        }
        let client = client
        let sent = writes.send(key, undoes: true) { [self] in
            guard let made = made[key] else { return true }
            let isUndone = await perform {
                switch made {
                case let .wish(id): try await client.removeWish(id)
                case let .book(id): try await client.deleteBook(id)
                case let .edition(id): try await client.stopAwaiting(id)
                case let .known(key): try await client.forgetKnown(key)
                }
            }
            if isUndone { self.made[key] = nil }
            return isUndone
        }
        guard await writes.isRefused(sent, key) else { return }
        withAnimation(.snappy) {
            wished.did(state, key)
            wished.refuse(key)
        }
    }

    func awaitEdition(_ item: ReleasedItem, _ format: ReleaseFormat) async {
        awaited.insert(item.id)
        if !(await perform({ _ = try await client.awaitReleased(item.draft, format, .discovery) })) {
            awaited.remove(item.id)
        }
    }

    // A card of Découvrir, from its "+" or its thumb.

    /// "+": the book onto the wish list, whatever brought it.
    func wish(_ card: NewsCard, as format: ReleaseFormat? = nil) async {
        switch card {
        case let .friend(move): await wish(move.lead, as: format ?? .book)
        case let .released(item): await wish(item, as: format)
        case let .upcoming(release):
            let base = ReleasedItem.release(release, day: .now).draft
            let draft = format.map { base.wished(as: $0) } ?? base
            await wish(key: card.key) { try await $0.wishReleased(draft) }
        case let .suggestion(suggestion):
            var draft = format.map { suggestion.draft.wished(as: $0) } ?? suggestion.draft
            draft.coverURL = suggestion.coverURL
            await wish(key: card.key) { [draft] in try await $0.wishDiscovery(draft, .discovery) }
        case let .award(winner):
            var draft = format.map { winner.draft.wished(as: $0) } ?? winner.draft
            draft.coverURL = winner.coverURL
            await wish(key: card.key) { [draft] in try await $0.wishDiscovery(draft, .award) }
        case let .acclaimed(book):
            let draft = format.map { book.draft.wished(as: $0) } ?? book.draft
            await wish(key: card.key) { try await $0.wishDiscovery(draft, .discovery) }
        }
    }

    /// A second tap on the wished "Envies": the wish made here is taken back,
    /// an edition of the wish list's rail stops being awaited — as "Retirer"
    /// does on the wish list. The button turns back at once; back again if
    /// the server refused.
    func unwish(_ card: NewsCard) async {
        let key = card.key
        let client = client
        if writes.isBusy(key) || made[key] != nil {
            await takeBack(key, .wished)
        } else if let editionId = card.awaitedEditionId {
            wished.drop(key)
            if !(await perform({ try await client.stopAwaiting(editionId) })) {
                wished.restore(key)
            }
        }
    }

    /// "Pas intéressé" from a card's eye: black and white at once, back in
    /// colour if the server refused. It leaves once its button has filled
    /// (`setHidden`), or when the reader comes back to the page before that
    /// (`loadOnAppear`).
    func dismiss(_ card: NewsCard) async {
        let client = client
        let write: () async throws -> Void
        switch card {
        case let .suggestion(suggestion):
            write = { try await client.dismissSuggestion(suggestion.id) }
        case let .award(winner):
            guard let key = winner.key else { return }
            write = { try await client.dismissWinner(key) }
        case let .acclaimed(book):
            write = { try await client.dismissAcclaimed(book.key) }
        default:
            return
        }
        withAnimation(.smooth) { wished.turnDown(card.key) }
        if !(await perform(write)) {
            // Refused after the card had left: it comes back.
            withAnimation(.smooth) {
                wished.reconsider(card.key)
                dismissed.remove(card.key)
            }
        }
    }

    /// A card out of the page: its eye was not taken back in time, or its book was turned down on its own
    /// page. Back in it when that page takes the refusal back. The server was
    /// told already.
    func setHidden(_ hidden: Bool, _ card: NewsCard) {
        withAnimation(.smooth) {
            if hidden {
                if wished.isTakenHere(card) { leave(card.key) }
                dismissed.insert(card.key)
                wished.reconsider(card.key)
            } else {
                bringBack(card.key)
            }
        }
    }

    /// The page left: the cards of the books taken go with the visit, but the
    /// one whose own page opened, which still says and undoes the choice.
    func leaveTaken(but isOpen: (String) -> Bool) {
        for key in wished.takenHere where !isOpen(key) {
            leave(key)
            dismissed.insert(key)
        }
    }

    /// A card gone with its book taken. A friend's book, a release or a
    /// prize stays away for good on this device; the server drops the others.
    private func leave(_ key: String) {
        wished.forget(key)
        if !["suggestion-", "acclaimed-"].contains(where: key.hasPrefix) { leftStore?.see(key) }
    }

    private func bringBack(_ key: String) {
        dismissed.remove(key)
        leftStore?.unsee(key)
    }

    /// The eye pressed again in time: the book interests the reader after all, back in colour and kept.
    func reconsider(_ card: NewsCard) async {
        let client = client
        let write: () async throws -> Void
        switch card {
        case let .suggestion(suggestion):
            write = { try await client.reconsiderSuggestion(suggestion.id) }
        case let .award(winner):
            guard let key = winner.key else { return }
            write = { try await client.reconsiderWinner(key) }
        case let .acclaimed(book):
            write = { try await client.reconsiderAcclaimed(book.key) }
        default:
            return
        }
        withAnimation(.smooth) { wished.reconsider(card.key) }
        if !(await perform(write)) {
            withAnimation(.smooth) { wished.turnDown(card.key) }
        }
    }

    /// The "+ Ajouter" of a large card: onto the pile or among the books
    /// read, in the format chosen, whatever brought the book, kept from
    /// friends when `hidden`. Its capsule then says it.
    func add(_ card: NewsCard, _ status: CopiedStatus, as format: BookFormat, hidden: Bool) async {
        let client = client
        let add: () async throws -> String
        switch card {
        case let .friend(move):
            let event = move.lead
            add = { try await client.addFriendBook(event.friendId, event.bookId, status, format, hidden) }
        case let .released(item):
            let draft = item.draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden)
            add = { try await client.addReleased(draft) }
        case let .upcoming(release):
            let draft = ReleasedItem.release(release, day: .now).draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden)
            add = { try await client.addReleased(draft) }
        case let .suggestion(suggestion):
            var draft = suggestion.draft
            draft.coverURL = suggestion.coverURL
            let taken = draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden)
            add = { try await client.addReleased(taken) }
        case let .award(winner):
            var draft = winner.draft
            draft.coverURL = winner.coverURL
            let taken = draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden)
            add = { try await client.addReleased(taken) }
        case let .acclaimed(book):
            let taken = book.draft.taken(as: format, status == .read ? .read : .toRead, hidden: hidden)
            add = { try await client.addReleased(taken) }
        }
        let isAudio = format == .audiobook
        await take(card.key, as: status == .read ? .read(isAudio: isAudio) : .toRead(isAudio: isAudio)) {
            .book(try await add())
        }
    }

    /// The "+ Ajouter" of a large card: an edition in the phone's language
    /// awaited. Its capsule then says which.
    func awaitEdition(_ card: NewsCard, _ format: ReleaseFormat) async {
        let client = client
        let write: () async throws -> String
        switch card {
        case let .friend(move):
            let event = move.lead
            write = { try await client.awaitFriendBook(event.friendId, event.bookId, format) }
        // Filed as a wish from the same card is: Actu's releases with the
        // discoveries.
        case let .released(item):
            let draft = item.draft
            write = { try await client.awaitReleased(draft, format, .discovery) }
        case let .upcoming(release):
            let draft = ReleasedItem.release(release, day: .now).draft
            write = { try await client.awaitReleased(draft, format, .discovery) }
        case let .suggestion(suggestion):
            let draft = suggestion.awaitedDraft
            write = { try await client.awaitReleased(draft, format, .discovery) }
        case let .award(winner):
            let draft = winner.awaitedDraft
            write = { try await client.awaitReleased(draft, format, .award) }
        case let .acclaimed(book):
            let draft = book.draft
            write = { try await client.awaitReleased(draft, format, .discovery) }
        }
        await take(card.key, as: .awaited(format)) { .edition(try await write()) }
    }

    /// The "+ Ajouter" of a large card: the story known already, read or seen
    /// on screen, with no book of it kept. Its capsule then says how.
    func know(_ card: NewsCard, _ known: KnownAs) async {
        let client = client
        let story = card.story
        await take(card.key, as: .known(known.how)) { .known(try await client.tellKnown(story, known)) }
    }

    /// A card's capsule pressed: what its "+ Ajouter" did is taken back, and
    /// "+ Ajouter" comes back.
    func undo(_ card: NewsCard, isWished: Bool) async {
        switch wished.state(of: card, isWished: isWished) {
        case .wished: await unwish(card)
        case let state? where state != .owned: await takeBack(card.key, state)
        default: return
        }
    }

    // Whom to heart, from their portrait.

    /// The heart given or taken back at once; back to what the server holds
    /// if it refused, unless another tap turned it over since.
    func heart(_ person: PersonToHeart, _ isHearted: Bool) async {
        heldCards.insert(person.kind)
        setHeart(person, isHearted)
        let client = client
        let previous = heartWrites[person.id]
        let write = Task {
            _ = await previous?.value
            let wentThrough = await perform { try await client.heart(person, isHearted) }
            if wentThrough {
                if isHearted { heartsKept.insert(person.id) } else { heartsKept.remove(person.id) }
            }
        }
        heartWrites[person.id] = write
        await write.value
        guard heartWrites[person.id] == write else { return }
        heartWrites[person.id] = nil
        // The next visit asked the server anew: nothing of this one is left.
        guard heldCards.contains(person.kind) else { return }
        setHeart(person, heartsKept.contains(person.id))
        // No heart of the card left: the server says again whom to offer.
        let people = missingFavorites[person.kind].people
        if !people.contains(where: { hearted.contains($0.id) || heartWrites[$0.id] != nil }) {
            heldCards.remove(person.kind)
        }
    }

    private func setHeart(_ person: PersonToHeart, _ isHearted: Bool) {
        guard hearted.contains(person.id) != isHearted else { return }
        withAnimation(.snappy) {
            if isHearted { hearted.insert(person.id) } else { hearted.remove(person.id) }
        }
    }

    /// Whom to heart once the cards that got a heart have gone: what the next
    /// visit opens on.
    private var stillMissing: MissingFavorites {
        var missing = missingFavorites
        for kind in heldCards where missing[kind].people.contains(where: { hearted.contains($0.id) }) {
            missing[kind] = PeopleToHeart()
        }
        return missing
    }

    /// Runs a write, reporting a failure. True once it went through.
    private func perform(_ write: () async throws -> Void) async -> Bool {
        do {
            try await write()
            return true
        } catch {
            if !isCancellation(error) { reportError(error) }
            return false
        }
    }

    /// Written off the main actor, the feed's first page at most.
    private func saveSnapshot() {
        guard let cache else { return }
        let snapshot = Snapshot(
            events: Array(events.prefix(Self.pageSize)),
            liked: liked,
            releases: releases,
            yearReleases: yearReleases,
            narratorNews: narratorNews,
            awardSections: awardSections,
            readersChoice: readersChoice,
            suggestions: suggestions,
            wishlistReleases: wishlistReleases,
            acclaimed: acclaimed,
            missingFavorites: stillMissing
        )
        Task.detached { cache.write(snapshot) }
    }

    /// Every section of the opening, each told apart as answered or failed.
    private typealias Opening = (
        feed: Result<CursorPage<FeedEvent>, Error>,
        liked: Result<[FeedEvent], Error>,
        upcoming: Result<[UpcomingRelease], Error>,
        narratorNews: Result<[NarratorNews], Error>,
        yearReleases: Result<[UpcomingRelease], Error>,
        awards: Result<[AwardSection], Error>,
        readersChoice: Result<[AwardWinner], Error>,
        discoveries: Result<[Suggestion], Error>,
        wishlist: Result<[UpcomingRelease], Error>,
        acclaimed: Result<[AcclaimedBook], Error>,
        missingFavorites: Result<MissingFavorites, Error>
    )

    /// The opening in one request, which reads the library once for every
    /// section. Should a field come back in error, each section is asked
    /// alone, as before: the one that fails keeps what it last showed.
    private func fetchOpening() async -> Opening {
        let client = client
        if let opening = client.opening {
            switch await capture({ try await opening(Self.pageSize) }) {
            case let .success(found):
                return (
                    .success(found.feed), .success(found.liked), .success(found.upcoming), .success(found.narratorNews),
                    .success(found.yearReleases), .success(found.awards), .success(found.readersChoice), .success(found.discoveries),
                    .success(found.wishlistReleases), .success(found.acclaimed), .success(found.missingFavorites)
                )
            case let .failure(error) where !GraphQLHelpers.answeredWithErrors(error):
                return (
                    .failure(error), .failure(error), .failure(error), .failure(error), .failure(error), .failure(error),
                    .failure(error), .failure(error), .failure(error), .failure(error), .failure(error)
                )
            case .failure:
                break
            }
        }
        async let page = capture { try await client.feed(nil, Self.pageSize) }
        async let favourites = capture { try await client.friendsLiked() }
        async let upcoming = capture { try await client.upcoming() }
        async let narrated = capture { try await client.narratorNews() }
        async let released = capture { try await client.yearReleases() }
        async let prizes = capture { try await client.awards() }
        async let votes = capture { try await client.readersChoice() }
        async let picks = capture { try await client.discoveries() }
        async let wishlist = capture { try await client.wishlistReleases() }
        async let charts = capture { try await client.acclaimed() }
        async let missing = capture { try await client.missingFavorites() }
        return await (page, favourites, upcoming, narrated, released, prizes, votes, picks, wishlist, charts, missing)
    }

    private func capture<T: Sendable>(_ work: @Sendable () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await work()) } catch { return .failure(error) }
    }
}

private extension NewsCard {
    /// The story the card offers, as telling it known names it.
    var story: KnownStory {
        switch self {
        case let .friend(move): KnownStory(title: move.lead.title, authors: move.lead.authors)
        case let .released(.release(release, _)), let .upcoming(release): KnownStory(release)
        case let .released(item): KnownStory(item.draft)
        case let .suggestion(suggestion): KnownStory(suggestion.cover, originalTitle: suggestion.originalTitle)
        case let .award(winner): KnownStory(winner.cover, originalTitle: winner.originalTitle)
        case let .acclaimed(book): KnownStory(book.draft)
        }
    }
}

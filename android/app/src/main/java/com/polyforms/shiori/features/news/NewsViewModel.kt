package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.discover.components.organisms.taken
import com.polyforms.shiori.features.home.SeenReleases
import com.polyforms.shiori.shared.WriteQueue
import com.polyforms.shiori.shared.keeping
import com.polyforms.shiori.shared.components.molecules.ADD_MENU_FOLD_MS
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import java.time.LocalDate
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.AwardSection
import com.polyforms.shiori.features.discover.AwardWinner
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.components.organisms.wished
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.wishlist.Wish
import com.polyforms.shiori.shared.ApiError
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.CursorPage
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.components.molecules.TakenState
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.ZoneId

/**
 * The Actualités tab's state: the friends' moves page by page and the releases, discoveries and
 * prizes the agenda is laid from. The tab opens on what it last showed: a `SnapshotCache` hands it
 * back from disk before a byte is asked of the network, and the answer slides in over it.
 *
 * @param caching off in tests, which must neither read nor leave a snapshot on disk.
 */
class NewsViewModel(
    private val client: NewsClient,
    private val scope: CoroutineScope,
    caching: Boolean = true,
    /**
     * The cards of a friend's book, a release or a prize that left once taken, kept on the device:
     * the server goes on telling them, as news, while it drops a discovery or a popular book by itself.
     */
    private val leftStore: SeenReleases? = if (caching) SeenReleases.takenCards else null,
) {
    /** What the tab opens on: the feed's first page and everything around it. */
    @Serializable
    private data class Snapshot(
        val events: List<FeedEvent>,
        val releases: List<UpcomingRelease>,
        val yearReleases: List<UpcomingRelease>,
        val narratorNews: List<NarratorNews>,
        val awardSections: List<AwardSection> = emptyList(),
        val suggestions: List<Suggestion> = emptyList(),
        val popular: List<Suggestion> = emptyList(),
        val wishlistReleases: List<UpcomingRelease> = emptyList(),
        val liked: List<FeedEvent> = emptyList(),
        val missingFavorites: MissingFavorites = MissingFavorites(),
        val readersChoice: List<AwardWinner> = emptyList(),
    )

    private val cache = if (caching) SnapshotCache("news", 6, Snapshot.serializer()) else null
    private val preferences = if (caching) AppContext.get().getSharedPreferences("shiori", Context.MODE_PRIVATE) else null

    var events by mutableStateOf<List<FeedEvent>>(emptyList())
        private set

    /** "Ils ont aimé", in the server's order. */
    var liked by mutableStateOf<List<FeedEvent>>(emptyList())
        private set
    var releases by mutableStateOf<List<UpcomingRelease>>(emptyList())
        private set
    var yearReleases by mutableStateOf<List<UpcomingRelease>>(emptyList())
        private set

    /** The wish list rail, in the server's order. */
    var wishlistReleases by mutableStateOf<List<UpcomingRelease>>(emptyList())
        private set
    var narratorNews by mutableStateOf<List<NarratorNews>>(emptyList())
        private set

    /** The prizes' winners and the month's discoveries. */
    var awardSections by mutableStateOf<List<AwardSection>>(emptyList())
        private set

    /** What Goodreads' readers voted for. */
    var readersChoice by mutableStateOf<List<AwardWinner>>(emptyList())
        private set
    private var popular by mutableStateOf<List<Suggestion>>(emptyList())
    var suggestions by mutableStateOf<List<Suggestion>>(emptyList())
        private set

    /** Whom to heart, while no author, or no narrator, has one. */
    var missingFavorites by mutableStateOf(MissingFavorites())
        private set

    /** The people hearted from those cards on this visit, by id. */
    var hearted by mutableStateOf(emptySet<String>())
        private set

    /**
     * The cards touched on this visit. The first heart given, the server has nobody left to offer:
     * the card stays all the same until the next visit, so the reader can heart several.
     */
    private var heldCards = emptySet<PersonToHeart.Kind>()

    /** The last heart sent for each person: the next one waits for it, so two quick taps land in their order. */
    private val heartWrites = mutableMapOf<String, Job>()

    /** The hearts the server took on this visit, by person id. */
    private var heartsKept = emptySet<String>()

    /**
     * The cards whose book was turned down, or taken from the card and not taken back in time: gone
     * from the page at once.
     */
    var dismissed by mutableStateOf(leftStore?.all ?: emptySet())
        private set
    var isLoading by mutableStateOf(false)
        private set
    var isLoadingMore by mutableStateOf(false)
        private set
    var hasLoaded by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var pageFailed by mutableStateOf(false)
        private set

    /** What the reader made of the cards' buttons on this visit. */
    var wished by mutableStateOf(NewsWishes())
        private set

    /** Books the reader just took, greyed out at once: a friend's by its book id, a release by its row id. */
    val taken: Set<String> get() = wished.shelved
    var awaited by mutableStateOf(emptySet<String>())
        private set

    /** The pill chosen; null is "Tout". */
    var format by mutableStateOf<BookFormat?>(null)

    /** The friend picked among the stories; null is everyone. */
    var friendId by mutableStateOf<String?>(null)

    /** What a card's "+ Ajouter" made of its book on the server. */
    private sealed interface Made {
        data class Wish(val id: String) : Made
        data class Book(val id: String) : Made
        data class Edition(val id: String) : Made
    }

    /** By the card's key: its capsule pressed takes it back. */
    private val made = mutableMapOf<String, Made>()
    private val writes = WriteQueue(scope)
    private var moreOnServer = false
    private var cursor: String? = null
    private var generation = 0
    private var friendsSeenAt: Instant? = preferences?.getLong(FRIENDS_SEEN, 0)?.takeIf { it > 0 }?.let(Instant::ofEpochMilli)
    private var ringsSeenAt = friendsSeenAt

    init {
        cache?.read()?.let {
            events = it.events
            releases = it.releases
            yearReleases = it.yearReleases
            narratorNews = it.narratorNews
            awardSections = it.awardSections
            readersChoice = it.readersChoice
            popular = it.popular
            suggestions = it.suggestions
            wishlistReleases = it.wishlistReleases
            liked = it.liked
            missingFavorites = it.missingFavorites
        }
    }

    /** The Découvrir page: the week's agenda, what each day brought, the days to come. */
    fun agenda(now: Instant = Instant.now()): NewsAgenda = NewsAgenda.of(
        released = NewsFeedLayout.released(yearReleases, narratorNews, null, now),
        events = shownEvents,
        upcoming = calendar(now).dated,
        announced = releases,
        wishlist = wishlistReleases,
        suggestions = suggestions,
        awards = awardSections,
        dismissed = dismissed,
        now = now,
        liked = liked,
        readersChoice = readersChoice,
    ).copy(popular = popular.map(NewsCard::Discovery).filter { it.key !in dismissed })

    /** Every move, the books just taken marked as held. */
    val shownEvents: List<FeedEvent> get() = events.map { if (it.bookId in taken) it.copy(inLibrary = true) else it }

    fun released(now: Instant = Instant.now()) = NewsFeedLayout.released(yearReleases, narratorNews, format, now)

    /** The one feed: releases and friends' moves of the last thirty days. */
    fun feedSections(now: Instant = Instant.now()) = NewsFeedLayout.feedSections(released(now), shownEvents, format, friendId, now)

    /** The pills over the feed: the formats its unnarrowed lines are in. */
    fun pillFormats(now: Instant = Instant.now()): List<BookFormat> {
        val everything = NewsFeedLayout.feedSections(NewsFeedLayout.released(yearReleases, narratorNews, null, now), shownEvents, null, friendId, now)
        return NewsFeedLayout.pillFormats(everything, format)
    }

    /** Everything announced, whatever the pill. */
    fun calendar(now: Instant = Instant.now()) = ReleaseCalendar(releases, now)

    /** More moves to fetch while the oldest loaded still falls in the feed's thirty days. */
    val hasMore: Boolean
        get() {
            val oldest = events.minOfOrNull { it.at } ?: return false
            if (!moreOnServer) return false
            val since = Instant.now().atZone(ZoneId.systemDefault()).minusDays(NewsFeedLayout.RELEASED_DAYS).toInstant()
            return oldest >= since
        }

    val stories: List<FriendStory> get() = NewsFeedLayout.stories(events, ringsSeenAt)

    // Loading

    /** Each visit lights the rings of who moved since the last one, and lets the cards turned down or taken on the last one go. */
    suspend fun loadOnAppear(isOpen: (String) -> Boolean = { false }) {
        markFriendsSeen()
        if (wished.turnedDown.isNotEmpty()) {
            dismissed = dismissed + wished.turnedDown
            wished = wished.forgetTurnedDown()
        }
        leaveTaken(isOpen)
        // The cards touched on the last visit go, and the server is asked whether their news, or
        // they again, take the place.
        val hadCards = heldCards.isNotEmpty()
        if (hadCards) {
            missingFavorites = stillMissing
            heldCards = emptySet()
            hearted = emptySet()
            heartsKept = emptySet()
        }
        if (!hasLoaded || hadCards) load()
    }

    /** The first page and the rest, asked together. Over rows already on screen a failure says nothing. */
    suspend fun load() {
        generation += 1
        val token = generation
        isLoading = !hasLoaded
        isLoadingMore = false
        val opening = fetchOpening()
        if (token != generation) return
        opening.feed.onSuccess {
            events = it.items
            cursor = it.endCursor
            moreOnServer = it.hasMore
            errorMessage = null
        }
        // A card whose book was just taken or turned down keeps its place while its button
        // fills, though the server no longer offers the book.
        val touched = wished.takenHere + wished.turnedDown
        fun <T> List<T>.keepingTouched(shown: List<T>, id: (T) -> String, key: (T) -> String): List<T> =
            keeping(shown.filter { key(it) in touched }, asIn = shown, id = id)
        opening.liked.onSuccess { found -> liked = found.keepingTouched(liked, { it.id }, { it.bookId }) }
        opening.upcoming.onSuccess { found -> releases = found.keepingTouched(releases, { it.id }, { NewsCard.Upcoming(it).key }) }
        opening.narratorNews.onSuccess { found ->
            narratorNews = found.keepingTouched(narratorNews, { it.id }, { ReleasedItem.Narrator(it, LocalDate.now()).id })
        }
        opening.yearReleases.onSuccess { found ->
            yearReleases = found.keepingTouched(yearReleases, { it.id }, { ReleasedItem.Release(it, LocalDate.now()).id })
        }
        opening.popular.onSuccess { found -> popular = found.keepingTouched(popular, { it.id }, { NewsCard.Discovery(it).key }) }
        opening.awards.onSuccess { found ->
            awardSections = found.map { section ->
                val shown = awardSections.firstOrNull { it.id == section.id }?.winners ?: return@map section
                section.copy(winners = section.winners.keepingTouched(shown, { it.id }, { NewsCard.Award(it).key }))
            }
        }
        opening.readersChoice.onSuccess { found -> readersChoice = found.keepingTouched(readersChoice, { it.id }, { NewsCard.Award(it).key }) }
        opening.discoveries.onSuccess { found -> suggestions = found.keepingTouched(suggestions, { it.id }, { NewsCard.Discovery(it).key }) }
        opening.wishlist.onSuccess { wishlistReleases = it }
        opening.missingFavorites.onSuccess { found ->
            missingFavorites = heldCards.fold(found) { shown, kind -> shown.with(kind, missingFavorites[kind]) }
        }
        opening.feed.exceptionOrNull()?.takeIf { !isCancellation(it) }?.let {
            val message = reportError(it)
            if (events.isEmpty()) errorMessage = message
        }
        listOf(opening.upcoming, opening.narratorNews, opening.yearReleases, opening.awards, opening.readersChoice, opening.popular, opening.discoveries, opening.wishlist, opening.liked, opening.missingFavorites)
            .mapNotNull { it.exceptionOrNull() }
            .distinct()
            .filter { it !== opening.feed.exceptionOrNull() && !isCancellation(it) }
            .forEach { reportError(it) }
        hasLoaded = true
        isLoading = false
        if (opening.feed.isSuccess) saveSnapshot()
    }

    suspend fun loadMore() {
        val after = cursor ?: return
        if (!hasMore || isLoadingMore) return
        isLoadingMore = true
        pageFailed = false
        val token = generation
        try {
            val page = client.feed(after, PAGE_SIZE)
            if (token != generation) return
            val known = events.map { it.id }.toSet()
            events = events + page.items.filter { it.id !in known }
            cursor = page.endCursor
            moreOnServer = page.hasMore
        } catch (error: Exception) {
            if (isCancellation(error) || token != generation) return
            pageFailed = true
            reportError(error)
        } finally {
            if (token == generation) isLoadingMore = false
        }
    }

    /** Reached a row near the end of what is loaded. */
    fun prefetchIfNeeded(id: String) {
        val ids = events.map { it.id }
        val index = ids.indexOf(id)
        if (index >= 0 && index >= ids.size - 8) scope.launch { loadMore() }
    }

    /** The rings keep what they showed until the next visit. */
    private fun markFriendsSeen() {
        ringsSeenAt = friendsSeenAt
        val now = Instant.now()
        friendsSeenAt = now
        preferences?.edit()?.putLong(FRIENDS_SEEN, now.toEpochMilli())?.apply()
    }

    // A card's "+" and its eye

    /** "+": the book onto the wish list, whatever brought it, in the format of the menu's section. */
    suspend fun wish(card: NewsCard, format: ReleaseFormat? = null) {
        when (card) {
            is NewsCard.Friend -> wish(card.key) { it.wishFriendBook(card.move.lead.friendId, card.move.lead.bookId, format ?: ReleaseFormat.BOOK) }
            is NewsCard.Released -> {
                val draft = format?.let { card.item.draft.wished(it) } ?: card.item.draft
                wish(card.key) { it.wishReleased(draft) }
            }
            is NewsCard.Upcoming -> {
                val base = ReleasedItem.Release(card.release, java.time.LocalDate.now()).draft
                val draft = format?.let { base.wished(it) } ?: base
                wish(card.key) { it.wishReleased(draft) }
            }
            is NewsCard.Discovery -> {
                val draft = (format?.let { card.suggestion.draft.wished(it) } ?: card.suggestion.draft).copy(coverURL = card.suggestion.coverURL)
                wish(card.key) { it.wishDiscovery(draft, Wish.Origin.DISCOVERY) }
            }
            is NewsCard.Award -> {
                val draft = (format?.let { card.winner.draft.wished(it) } ?: card.winner.draft).copy(coverURL = card.winner.coverURL)
                wish(card.key) { it.wishDiscovery(draft, Wish.Origin.AWARD) }
            }
        }
    }

    private suspend fun wish(key: String, write: suspend (NewsClient) -> String) = take(key, TakenState.Wished) { Made.Wish(write(client)) }

    /**
     * The choice said at once, once the menu has folded, and sent behind; back if the server
     * refused. What it made is kept for a second tap.
     */
    private suspend fun take(key: String, state: TakenState, write: suspend () -> Made) {
        val sent = writes.send(key) { perform { made[key] = write() } }
        delay(ADD_MENU_FOLD_MS)
        wished = wished.did(state, key)
        if (!writes.isRefused(sent, key)) return
        wished = wished.takeBack(key).refuse(key)
        // Refused after the card had left: it comes back.
        bringBack(key)
    }

    /** The choice taken back at once, and undone on the server once it has it; said again if the server refused. */
    private suspend fun takeBack(key: String, state: TakenState) {
        wished = wished.takeBack(key)
        bringBack(key)
        val sent = writes.send(key, undoes = true) {
            val done = made[key] ?: return@send true
            val isUndone = perform {
                when (done) {
                    is Made.Wish -> client.removeWish(done.id)
                    is Made.Book -> client.deleteBook(done.id)
                    is Made.Edition -> client.stopAwaiting(done.id)
                }
            }
            if (isUndone) made.remove(key)
            isUndone
        }
        if (writes.isRefused(sent, key)) wished = wished.did(state, key).refuse(key)
    }

    /**
     * A second tap on the wished "Envies": the wish made here is taken back, an edition of the
     * wish list's rail stops being awaited. Back again if the server refused.
     */
    suspend fun unwish(card: NewsCard) {
        val key = card.key
        val editionId = card.awaitedEditionId
        if (writes.isBusy(key) || key in made) {
            takeBack(key, TakenState.Wished)
        } else if (editionId != null) {
            wished = wished.drop(key)
            if (!perform { client.stopAwaiting(editionId) }) wished = wished.restore(key)
        }
    }

    /**
     * "Pas intéressé" from a card's eye: black and white at once, back in colour if refused. It
     * leaves once its button has filled ([setHidden]), or when the reader comes back to the page
     * before that ([loadOnAppear]).
     */
    suspend fun dismiss(card: NewsCard) {
        val write: suspend () -> Unit = when (card) {
            is NewsCard.Discovery -> ({ card.suggestion.chartKey?.let { client.dismissPopular(it) } ?: client.dismissSuggestion(card.suggestion.id) })
            is NewsCard.Award -> card.winner.key?.let { key -> { client.dismissWinner(key) } } ?: return
            else -> return
        }
        wished = wished.turnDown(card.key)
        if (!perform(write)) {
            // Refused after the card had left: it comes back.
            wished = wished.reconsider(card.key)
            dismissed = dismissed - card.key
        }
    }

    /**
     * A card out of the page: its eye, or what its "+ Ajouter" made of the book, was not taken back
     * in time, or its book was turned down on its own page. Back in it when that page takes the
     * refusal back. The server was told already.
     */
    fun setHidden(hidden: Boolean, card: NewsCard) {
        if (hidden) {
            if (wished.isTakenHere(card)) leave(card.key)
            dismissed = dismissed + card.key
            wished = wished.reconsider(card.key)
        } else {
            bringBack(card.key)
        }
    }

    /**
     * The page left: the cards of the books taken go with the visit, but the one whose own page
     * is open or put away ([isOpen]), which still says and undoes the choice.
     */
    fun leaveTaken(isOpen: (String) -> Boolean) {
        for (key in wished.takenHere) {
            if (isOpen(key)) continue
            leave(key)
            dismissed = dismissed + key
        }
    }

    /**
     * A card gone with its book taken. A friend's book, a release or a prize stays away for good on
     * this device; the server drops the others.
     */
    private fun leave(key: String) {
        wished = wished.forget(key)
        if (!key.startsWith("suggestion-")) leftStore?.see(key)
    }

    private fun bringBack(key: String) {
        dismissed = dismissed - key
        leftStore?.unsee(key)
    }

    /** The eye pressed again in time: back in colour and kept. */
    suspend fun reconsider(card: NewsCard) {
        val write: suspend () -> Unit = when (card) {
            is NewsCard.Discovery -> ({ card.suggestion.chartKey?.let { client.reconsiderPopular(it) } ?: client.reconsiderSuggestion(card.suggestion.id) })
            is NewsCard.Award -> card.winner.key?.let { key -> { client.reconsiderWinner(key) } } ?: return
            else -> return
        }
        wished = wished.reconsider(card.key)
        if (!perform(write)) wished = wished.turnDown(card.key)
    }

    /** "+ Ajouter": onto the pile or among the books read, in the format chosen, hidden from friends or not. Its capsule says it. */
    suspend fun add(card: NewsCard, status: CopiedStatus, format: BookFormat, hidden: Boolean = false) {
        val reading = if (status == CopiedStatus.READ) ReadingStatus.READ else ReadingStatus.TO_READ
        val add: suspend () -> String = when (card) {
            is NewsCard.Friend -> ({ client.addFriendBook(card.move.lead.friendId, card.move.lead.bookId, status, format, hidden) })
            is NewsCard.Released -> card.item.draft.taken(format, reading, hidden).let { draft -> { client.addReleased(draft) } }
            is NewsCard.Upcoming -> ReleasedItem.Release(card.release, java.time.LocalDate.now()).draft.taken(format, reading, hidden).let { draft -> { client.addReleased(draft) } }
            is NewsCard.Discovery -> card.suggestion.draft.copy(coverURL = card.suggestion.coverURL).taken(format, reading, hidden).let { draft -> { client.addReleased(draft) } }
            is NewsCard.Award -> card.winner.draft.copy(coverURL = card.winner.coverURL).taken(format, reading, hidden).let { draft -> { client.addReleased(draft) } }
        }
        val isAudio = format == BookFormat.AUDIOBOOK
        take(card.key, if (status == CopiedStatus.READ) TakenState.Read(isAudio) else TakenState.ToRead(isAudio)) { Made.Book(add()) }
    }

    /** "+ Ajouter": an edition in the phone's language awaited. Its capsule then says which. */
    suspend fun awaitEdition(card: NewsCard, format: ReleaseFormat) {
        val write: suspend () -> String = when (card) {
            is NewsCard.Friend -> ({ client.awaitFriendBook(card.move.lead.friendId, card.move.lead.bookId, format) })
            // Filed as a wish from the same card is: Actu's releases with the discoveries.
            is NewsCard.Released -> ({ client.awaitReleased(card.item.draft, format, Wish.Origin.DISCOVERY) })
            is NewsCard.Upcoming -> ReleasedItem.Release(card.release, java.time.LocalDate.now()).draft.let { draft -> { client.awaitReleased(draft, format, Wish.Origin.DISCOVERY) } }
            is NewsCard.Discovery -> ({ client.awaitReleased(card.suggestion.awaitedDraft, format, Wish.Origin.DISCOVERY) })
            is NewsCard.Award -> ({ client.awaitReleased(card.winner.awaitedDraft, format, Wish.Origin.AWARD) })
        }
        take(card.key, TakenState.Awaited(format)) { Made.Edition(write()) }
    }

    /** A card's capsule pressed: what its "+ Ajouter" did is taken back, and "+ Ajouter" comes back. */
    suspend fun undo(card: NewsCard, isWished: Boolean) {
        when (val state = wished.state(card, isWished)) {
            TakenState.Wished -> unwish(card)
            TakenState.Owned, null -> Unit
            else -> takeBack(card.key, state)
        }
    }

    // Whom to heart, from their portrait.

    /**
     * The heart given or taken back at once; back to what the server holds if it refused, unless
     * another tap turned it over since.
     */
    suspend fun heart(person: PersonToHeart, isHearted: Boolean) {
        heldCards = heldCards + person.kind
        setHeart(person, isHearted)
        val previous = heartWrites[person.id]
        val write = scope.launch {
            previous?.join()
            if (perform { client.heart(person, isHearted) }) heartsKept = if (isHearted) heartsKept + person.id else heartsKept - person.id
        }
        heartWrites[person.id] = write
        write.join()
        if (heartWrites[person.id] !== write) return
        heartWrites.remove(person.id)
        // The next visit asked the server anew: nothing of this one is left.
        if (person.kind !in heldCards) return
        setHeart(person, person.id in heartsKept)
        // No heart of the card left: the server says again whom to offer.
        if (missingFavorites[person.kind].people.none { it.id in hearted || it.id in heartWrites }) heldCards = heldCards - person.kind
    }

    private fun setHeart(person: PersonToHeart, isHearted: Boolean) {
        hearted = if (isHearted) hearted + person.id else hearted - person.id
    }

    /** Whom to heart once the cards that got a heart have gone: what the next visit opens on. */
    private val stillMissing: MissingFavorites
        get() = heldCards.fold(missingFavorites) { missing, kind ->
            if (missing[kind].people.any { it.id in hearted }) missing.with(kind, PeopleToHeart()) else missing
        }

    /** Runs a write, reporting a failure. True once it went through. */
    private suspend fun perform(write: suspend () -> Unit): Boolean = try {
        write()
        true
    } catch (error: Exception) {
        if (!isCancellation(error)) reportError(error)
        false
    }

    private fun saveSnapshot() {
        val cache = cache ?: return
        val snapshot = Snapshot(events.take(PAGE_SIZE), releases, yearReleases, narratorNews, awardSections, suggestions, popular, wishlistReleases, liked, stillMissing, readersChoice)
        scope.launch(Dispatchers.IO) { cache.write(snapshot) }
    }

    /** Every section of the opening, each told apart as answered or failed. */
    private class Opening(
        val feed: Result<CursorPage<FeedEvent>>,
        val upcoming: Result<List<UpcomingRelease>>,
        val narratorNews: Result<List<NarratorNews>>,
        val yearReleases: Result<List<UpcomingRelease>>,
        val awards: Result<List<AwardSection>>,
        val discoveries: Result<List<Suggestion>>,
        val wishlist: Result<List<UpcomingRelease>>,
        val popular: Result<List<Suggestion>>,
        val liked: Result<List<FeedEvent>>,
        val missingFavorites: Result<MissingFavorites>,
        val readersChoice: Result<List<AwardWinner>>,
    )

    /**
     * The opening in one request, which reads the library once for every section. Should a field
     * come back in error, each section is asked alone: the one that fails keeps what it showed.
     */
    private suspend fun fetchOpening(): Opening {
        client.opening?.let { opening ->
            val found = runCatching { opening(PAGE_SIZE) }
            found.onSuccess {
                return Opening(
                    Result.success(it.feed), Result.success(it.upcoming), Result.success(it.narratorNews),
                    Result.success(it.yearReleases), Result.success(it.awards), Result.success(it.discoveries),
                    Result.success(it.wishlistReleases), Result.success(it.popular),
                    Result.success(it.liked), Result.success(it.missingFavorites), Result.success(it.readersChoice),
                )
            }
            val error = found.exceptionOrNull()!!
            if (!answeredWithErrors(error)) {
                return Opening(
                    Result.failure(error), Result.failure(error), Result.failure(error), Result.failure(error), Result.failure(error),
                    Result.failure(error), Result.failure(error), Result.failure(error), Result.failure(error), Result.failure(error),
                    Result.failure(error),
                )
            }
        }
        return coroutineScope {
            val page = async { runCatching { client.feed(null, PAGE_SIZE) } }
            val upcoming = async { runCatching { client.upcoming() } }
            val narrated = async { runCatching { client.narratorNews() } }
            val released = async { runCatching { client.yearReleases() } }
            val prizes = async { runCatching { client.awards() } }
            val votes = async { runCatching { client.readersChoice() } }
            val charts = async { runCatching { client.popular() } }
            val picks = async { runCatching { client.discoveries() } }
            val wishlist = async { runCatching { client.wishlistReleases() } }
            val favourites = async { runCatching { client.friendsLiked() } }
            val missing = async { runCatching { client.missingFavorites() } }
            Opening(
                page.await(), upcoming.await(), narrated.await(), released.await(), prizes.await(), picks.await(), wishlist.await(), charts.await(),
                favourites.await(), missing.await(), votes.await(),
            )
        }
    }

    /** The server answered, with an error on one field: each section is worth asking alone. */
    private fun answeredWithErrors(error: Throwable) = error is ApiError.GraphQL || error is ApiError.Domain

    companion object {
        const val PAGE_SIZE = 20
        private const val FRIENDS_SEEN = "news.friendsSeenAt"
    }
}

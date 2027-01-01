package com.polyforms.shiori.features.home

import kotlinx.coroutines.CoroutineStart
import com.polyforms.shiori.features.home.components.organisms.HomeHeroItem
import com.polyforms.shiori.shared.keeping
import com.polyforms.shiori.features.friends.CopiedStatus
import com.polyforms.shiori.features.friends.ReceivedRecommendation
import com.polyforms.shiori.features.home.components.organisms.RecommendationTake
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.AwaitedState
import com.polyforms.shiori.features.discover.DiscoveryVolume
import com.polyforms.shiori.features.discover.DismissalReason
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.discover.Suggestion
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoice
import com.polyforms.shiori.features.discover.components.organisms.DiscoveryChoices
import com.polyforms.shiori.features.discover.components.organisms.taken
import com.polyforms.shiori.features.discover.components.organisms.wished
import com.polyforms.shiori.features.discover.shelfDraft
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.ReleaseDateText
import com.polyforms.shiori.shared.SnapshotCache
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.ListSerializer
import java.text.Collator
import java.time.Instant
import java.time.LocalDate

/** The Home: the dashboard, the releases of the week, the month's discoveries. */
class HomeViewModel(
    private val client: HomeClient,
    private val scope: CoroutineScope,
    private val caching: Boolean = true,
    private val seenStore: SeenReleases? = if (caching) SeenReleases() else null,
    private val widgetOwner: String? = null,
) {
    private var dashboardAt: Long? = null

    private fun publishWidgets() {
        val owner = widgetOwner ?: return
        WidgetPublisher.refresh(dashboard ?: return, dashboardAt, releases, discoveries, owner)
    }

    private val cache = if (caching) SnapshotCache("dashboard", 5, Dashboard.serializer()) else null
    private val releasesCache = if (caching) SnapshotCache("dashboard-releases", 3, ListSerializer(HomeRelease.serializer())) else null
    private val discoveriesCache = if (caching) SnapshotCache("dashboard-discoveries", 4, MonthlyDiscoveries.serializer()) else null

    var dashboard by mutableStateOf(cache?.read())
        private set
    var releases by mutableStateOf(releasesCache?.read() ?: emptyList())
        private set
    var discoveries by mutableStateOf(discoveriesCache?.read())
        private set
    /** The books friends recommended that lead the hero, the latest first. */
    var recommendations by mutableStateOf(emptyList<ReceivedRecommendation>())
        private set
    /**
     * What the hero's "+ Ajouter" made of each recommendation, with the id of what it made — the
     * book, the wish, the edition awaited — which its capsule takes back.
     */
    private val recommendationTakes = mutableMapOf<String, Pair<RecommendationTake, String>>()
    /**
     * The recommendations and the releases the reader took something of from the hero: the server
     * drops them, but they stay on screen until their button has filled, or the reader leaves the page.
     */
    private val takenRecommendations = mutableListOf<ReceivedRecommendation>()
    private val takenReleases = mutableListOf<HomeRelease>()
    /** The recommendations turned down since the page was reached: leaving it takes them off the line. */
    private val dismissedRecommendations = mutableSetOf<String>()
    /** The wishlist's latest books, the rail under the pile. */
    var wishes by mutableStateOf(LatestWishes())
        private set

    /** The editions the reader awaits, out or not: the releases draw them, and the wishlist's rail sets them among the wishes. */
    var awaited by mutableStateOf(emptyList<AwaitedEdition>())
        private set
    var isLookingUpDiscoveries by mutableStateOf(false)
        private set
    var isLoading by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set
    var actionError by mutableStateOf<String?>(null)

    /** What the hero asks the reader to set up, as the server last said. */
    var prompts by mutableStateOf(emptyList<HomePrompt>())
        private set
    /** The prompts turned down since the page opened: kept on screen, their eye filled, until the reader leaves. */
    private var heldPrompts by mutableStateOf(emptySet<HomePrompt>())
    /** The prompts turned down here, until the server's next answer says so. */
    private var dismissedPrompts by mutableStateOf(emptySet<HomePrompt>())

    /**
     * The one prompt the hero shows, after its other pages: the first the reader has not turned
     * down, or the one just turned down while the page is open. Never before the first book: the
     * empty shelf offers the same in its own rows.
     */
    val shownPrompt: HomePrompt?
        get() {
            if (dashboard?.libraryIsEmpty != false) return null
            return prompts.firstOrNull { it !in dismissedPrompts || it in heldPrompts }
        }

    private var seenReleases by mutableStateOf(seenStore?.all ?: emptySet())
    private var heldReleases by mutableStateOf(emptySet<String>())
    val hiddenReleases: Set<String> get() = seenReleases - heldReleases

    val isSearchingDiscoveries: Boolean
        get() = isLookingUpDiscoveries || (discoveries?.month == MonthlyDiscoveries.month(Instant.now()) && discoveries?.status == MonthlyDiscoveries.Status.SEARCHING)

    val discoveryChoices = DiscoveryChoices()

    /** The popular books of the reader's genres, which follow the discoveries on the hero, those the reader just took kept in place. */
    var popular by mutableStateOf<List<Suggestion>>(emptyList())
        private set

    suspend fun loadPopular() {
        try {
            showPopular(client.popular())
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            reportError(error)
        }
    }

    private fun showPopular(found: List<Suggestion>) {
        popular = found.keeping(taken.filter { it.chartKey != null }, asIn = popular) { it.id }
    }

    private val taken = mutableListOf<Suggestion>()
    private val booksRead = mutableMapOf<String, String>()
    /** The wishes made from a discovery, which "Envies" on its page takes back. */
    private val wishIds = mutableMapOf<String, String>()
    /** The books put on the pile from a discovery, and the editions awaited from one. */
    private val booksAdded = mutableMapOf<String, String>()
    private val awaitedIds = mutableMapOf<String, MutableMap<ReleaseFormat, String>>()
    private var loaded = false
    private var discoveriesRead = false
    private var loading: Deferred<Unit>? = null
    private var reloadAsked = false

    suspend fun load() {
        loading?.let {
            reloadAsked = true
            it.await()
            return
        }
        isLoading = true
        // Lazy: known as the load on its way before its first line runs.
        val task = scope.async(start = CoroutineStart.LAZY) {
            try {
                do {
                    reloadAsked = false
                    refresh()
                } while (reloadAsked)
            } finally {
                // Cleared here, in one go with the last check: whoever waits on the task may resume
                // before the one that started it, and the one that started it may leave first.
                loading = null
                isLoading = false
            }
        }
        loading = task
        task.start()
        task.await()
    }

    private suspend fun refresh() = coroutineScope {
        errorMessage = null
        val fetchedReleases = async { fetchReleaseSources() }
        val recommended = async { runCatching { client.recommendations() }.getOrNull() }
        val wished = async { runCatching { client.latestWishes() }.getOrNull() }
        try {
            val started = System.currentTimeMillis()
            val fetched = fetchTop()
            dashboardAt = started
            dashboard = fetched
            loaded = true
            cache?.let { cache -> scope.launch(Dispatchers.IO) { cache.write(fetched) } }
            scope.launch { lookUpDiscoveriesIfDue() }
        } catch (error: Exception) {
            if (!isCancellation(error)) errorMessage = reportError(error)
        }
        keep(fetchedReleases.await(), publish = false)
        recommended.await()?.let { found -> recommendations = found.keeping(takenRecommendations, asIn = recommendations) { it.id } }
        wished.await()?.let { wishes = it }
        // Once, on everything the load brought: each publication redraws every widget.
        publishWidgets()
    }

    /** The wishes alone, when one was made or dropped: the figures around them have not moved. */
    suspend fun reloadWishes() {
        try {
            wishes = client.latestWishes()
        } catch (error: Exception) {
            // The rail on screen stays.
            if (isCancellation(error)) throw error
            reportError(error)
        }
    }

    /**
     * A choice from a friend's recommendation's "+ Ajouter", in the hero, or null to take the last
     * one back. Answers whether the server took it.
     */
    suspend fun take(recommendation: ReceivedRecommendation, choice: RecommendationTake?): Boolean {
        val friendId = recommendation.friendId
        val bookId = recommendation.bookId
        if (takenRecommendations.none { it.id == recommendation.id }) takenRecommendations += recommendation
        try {
            when (choice) {
                is RecommendationTake.Add ->
                    recommendationTakes[recommendation.id] = choice to client.addRecommended(friendId, bookId, choice.status, choice.format, choice.hidden)
                is RecommendationTake.Wish ->
                    recommendationTakes[recommendation.id] = choice to client.wishRecommended(friendId, bookId, choice.format)
                is RecommendationTake.AwaitEdition ->
                    recommendationTakes[recommendation.id] = choice to client.awaitRecommended(friendId, bookId, choice.format)
                null -> recommendationTakes[recommendation.id]?.let { (made, id) ->
                    when (made) {
                        is RecommendationTake.Add -> client.deleteBook(id)
                        is RecommendationTake.Wish -> client.removeWish(id)
                        is RecommendationTake.AwaitEdition -> client.stopAwaiting(id)
                    }
                    recommendationTakes.remove(recommendation.id)
                }
            }
            return true
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            actionError = reportError(error)
            leadAgain(recommendation)
            return false
        }
    }

    /** Refused after the page had left: it leads again. */
    private fun leadAgain(recommendation: ReceivedRecommendation) {
        if (recommendations.none { it.id == recommendation.id }) recommendations = listOf(recommendation) + recommendations
    }

    /** What the hero's "+ Ajouter" made of each release, with the id of what it made, which its capsule takes back. */
    private val releaseTakes = mutableMapOf<String, Pair<RecommendationTake, String>>()

    /**
     * A choice from a release's "+ Ajouter", or null when its capsule takes the last one back: what
     * was made here, or the edition awaited before. Answers whether the server took it.
     */
    suspend fun take(release: HomeRelease, choice: RecommendationTake?): Boolean {
        if (takenReleases.none { it.id == release.id }) takenReleases += release
        try {
            if (choice != null) {
                val draft = release.draft ?: return false
                releaseTakes[release.id] = choice to when (choice) {
                    is RecommendationTake.Add ->
                        client.addBook(draft.taken(choice.format, if (choice.status == CopiedStatus.READ) ReadingStatus.READ else ReadingStatus.TO_READ, choice.hidden))
                    is RecommendationTake.Wish -> client.wish(draft.wished(choice.format))
                    is RecommendationTake.AwaitEdition -> client.awaitEdition(draft, choice.format)
                }
                // The reader left the page before the server answered.
                if (takenReleases.none { it.id == release.id }) seeForGood(release)
                return true
            }
            val made = releaseTakes[release.id]
            if (made != null) {
                when (made.first) {
                    is RecommendationTake.Add -> client.deleteBook(made.second)
                    is RecommendationTake.Wish -> client.removeWish(made.second)
                    is RecommendationTake.AwaitEdition -> client.stopAwaiting(made.second)
                }
                releaseTakes.remove(release.id)
            } else if (release is HomeRelease.Awaited) {
                client.stopAwaiting(release.edition.id)
            }
            // Taken back after the page had left: put forward again.
            unsee(release)
            return true
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            actionError = reportError(error)
            // Refused after the page had left: it is put forward again.
            if (choice != null) unsee(release)
            return false
        }
    }

    /**
     * The hero's eye on a friend's recommendation: it stays on the page, black and white, until its
     * time to be taken back is up. Answers whether the server took it: refused, the page stays. Asked
     * on the home's own scope: the page gone, the answer still reaches the server.
     */
    suspend fun dismiss(recommendation: ReceivedRecommendation, dismissed: Boolean): Boolean = scope.async {
        try {
            client.dismissRecommendation(recommendation.id, dismissed)
            if (dismissed) dismissedRecommendations += recommendation.id else dismissedRecommendations -= recommendation.id
            true
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            actionError = reportError(error)
            if (dismissed) leadAgain(recommendation)
            false
        }
    }.await()

    /**
     * The dashboard, with the month's discoveries and the hero's prompts in the same request.
     * Should it fail, each is asked alone: the discoveries apart, never in the figures' way.
     */
    private suspend fun fetchTop(): Dashboard = coroutineScope {
        val top = try {
            client.opening()
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            null
        }
        if (top != null) {
            discoveriesRead = true
            show(top.discoveries, publish = false)
            showPopular(top.popular)
            prompts = top.prompts
            return@coroutineScope top.dashboard
        }
        scope.launch { loadDiscoveries() }
        scope.launch { loadPopular() }
        client.dashboard()
    }

    /** Release sources that came back redraw the releases and the editions awaited of the wishlist's rail; a failure keeps both on screen. */
    private fun keep(sources: HomeReleaseSources?, publish: Boolean = true) {
        sources ?: return
        awaited = sources.awaited
        val fetched = releasesOf(sources)
        releases = fetched.keeping(takenReleases, asIn = releases) { it.id }
        if (publish) publishWidgets()
        releasesCache?.let { cache -> scope.launch(Dispatchers.IO) { cache.write(fetched) } }
    }

    suspend fun loadDiscoveries() {
        val found = runCatching { client.discoveries() }.getOrNull() ?: return
        discoveriesRead = true
        show(found)
        lookUpDiscoveriesIfDue()
    }

    private suspend fun lookUpDiscoveriesIfDue() {
        val board = dashboard ?: return
        if (isLookingUpDiscoveries || !discoveriesRead || board.libraryIsEmpty || !selectionIsDue(discoveries)) return
        isLookingUpDiscoveries = true
        try {
            var failures = 0
            repeat(SEARCH_POLLS) {
                try {
                    val found = client.lookUpDiscoveries()
                    show(found)
                    if (found.status != MonthlyDiscoveries.Status.SEARCHING) return
                } catch (error: Exception) {
                    if (isCancellation(error)) return
                    failures += 1
                    if (failures >= 3) return
                }
                delay(SEARCH_POLL_MILLIS)
            }
        } finally {
            isLookingUpDiscoveries = false
        }
    }

    private fun show(found: MonthlyDiscoveries, publish: Boolean = true) {
        discoveries = keepingTaken(found)
        if (publish) publishWidgets()
        discoveriesCache?.let { cache -> scope.launch(Dispatchers.IO) { cache.write(found) } }
    }

    private fun hold(suggestion: Suggestion) {
        if (taken.none { it.id == suggestion.id }) taken += suggestion
    }

    /** The reader left the page: what they took, turned down or saw leaves the line, out of sight, before they come back. */
    suspend fun releaseTaken() {
        heldReleases = emptySet()
        heldPrompts = emptySet()
        recommendations = recommendations.filterNot { it.id in dismissedRecommendations || it.id in recommendationTakes }
        dismissedRecommendations.clear()
        takenRecommendations.clear()
        if (takenReleases.isNotEmpty()) {
            takenReleases.filter { it.id in releaseTakes }.forEach(::seeForGood)
            takenReleases.clear()
            scope.launch { reloadReleases() }
        }
        if (taken.isEmpty()) return
        val hadPopular = taken.any { it.chartKey != null }
        val hadDiscoveries = taken.any { it.chartKey == null }
        taken.clear()
        coroutineScope {
            if (hadPopular) launch { loadPopular() }
            if (hadDiscoveries) launch { loadDiscoveries() }
        }
    }

    /**
     * A hero page whose book was turned down, or taken, and not taken back in time: it leaves the line
     * at once, the others held where they stand. The choice itself went out on the tap.
     */
    fun hideFromHero(item: HomeHeroItem) {
        when (item) {
            is HomeHeroItem.Release -> {
                takenReleases.removeAll { it.id == item.release.id }
                // Taken, it is seen too: the server may go on telling a release the reader wished for.
                seeForGood(item.release)
            }
            is HomeHeroItem.Prompt -> heldPrompts = heldPrompts - item.prompt
            is HomeHeroItem.Recommendation -> {
                takenRecommendations.removeAll { it.id == item.recommendation.id }
                recommendations = recommendations.filterNot { it.id == item.recommendation.id }
            }
            is HomeHeroItem.Discovery -> {
                val id = item.suggestion.id
                taken.removeAll { it.id == id }
                popular = popular.filterNot { it.id == id }
                discoveries = discoveries?.let { shown -> shown.copy(suggestions = shown.suggestions.filterNot { it.id == id }) }
            }
            // No eye on these.
            is HomeHeroItem.NeedsRatings, is HomeHeroItem.FewBooks -> Unit
        }
    }

    /** A release marked seen from the carousel's eye: kept on the device, and on screen until its time to be taken back is up or the reader leaves the page. */
    fun see(release: HomeRelease) {
        heldReleases = heldReleases + release.id
        seenReleases = seenReleases + release.id
        seenStore?.see(release.id)
    }

    /** Seen, and out of the line at once. */
    private fun seeForGood(release: HomeRelease) {
        see(release)
        heldReleases = heldReleases - release.id
    }

    /**
     * A prompt turned down from the hero's closed eye: kept on the account, and on screen until its
     * time to be taken back is up or the reader leaves the page. The eye pressed again, it is asked
     * again. Answers whether the server took it, which keeps the answer for every device: refused, the
     * prompt goes back as it stood.
     */
    suspend fun dismiss(prompt: HomePrompt, dismissed: Boolean): Boolean {
        heldPrompts = heldPrompts + prompt
        setDismissed(prompt, dismissed)
        return scope.async {
            try {
                client.dismissPrompt(prompt, dismissed)
                true
            } catch (error: Exception) {
                if (isCancellation(error)) throw error
                setDismissed(prompt, !dismissed)
                false
            }
        }.await()
    }

    private fun setDismissed(prompt: HomePrompt, dismissed: Boolean) {
        dismissedPrompts = if (dismissed) dismissedPrompts + prompt else dismissedPrompts - prompt
    }

    /** The eye pressed again: the release is put forward again. */
    fun unsee(release: HomeRelease) {
        seenReleases = seenReleases - release.id
        seenStore?.unsee(release.id)
    }

    private fun keepingTaken(found: MonthlyDiscoveries): MonthlyDiscoveries {
        val shown = discoveries?.suggestions
        if (taken.isEmpty() || shown == null) return found
        return found.copy(suggestions = found.suggestions.keeping(taken.filter { it.chartKey == null }, asIn = shown) { it.id })
    }

    suspend fun reloadReleases() = keep(fetchReleaseSources())

    /**
     * The sections in one request, which reads the library once for them. Should it fail, they are
     * asked one by one: null when either format of the rows could not be read, the editions awaited
     * left out when theirs could not.
     */
    private suspend fun fetchReleaseSources(): HomeReleaseSources? {
        try {
            client.releaseSources()?.let { return it }
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
        }
        return coroutineScope {
            val books = async { runCatching { client.discovery(ReleaseFormat.BOOK) }.getOrNull() }
            val audiobooks = async { runCatching { client.discovery(ReleaseFormat.AUDIOBOOK) }.getOrNull() }
            val recordings = async { runCatching { client.awaited(ReleaseFormat.AUDIOBOOK) }.getOrNull() }
            val translations = async { runCatching { client.awaited(ReleaseFormat.BOOK) }.getOrNull() }
            HomeReleaseSources(
                books = books.await() ?: return@coroutineScope null,
                audiobooks = audiobooks.await() ?: return@coroutineScope null,
                awaited = (recordings.await() ?: emptyList()) + (translations.await() ?: emptyList()),
            )
        }
    }

    /** The month's last releases and the coming ones, of the sagas followed and the editions awaited. */
    private fun releasesOf(sources: HomeReleaseSources): List<HomeRelease> {
        val rows = sources.books.rows + sources.audiobooks.rows
        val awaited = sources.awaited
        val collator = Collator.getInstance()
        val recentVolumes = rows.flatMap { saga -> saga.recent.map { HomeRelease.Volume(DiscoveryVolume(saga, it)) } }
        val since = recentSince()
        val recentAwaited = awaited
            .filter { edition -> edition.state == AwaitedState.AVAILABLE && edition.date?.let { it.length == 10 && it >= since } == true }
            .map { HomeRelease.Awaited(it) }
        // Newest first, so the ones kept are the latest out; the line itself reads oldest first.
        val recent = (recentVolumes + recentAwaited).sortedWith { a, b ->
            val byDate = (b.date ?: "").compareTo(a.date ?: "")
            if (byDate != 0) byDate else collator.compare(a.name, b.name)
        }
        val nextVolumes = rows.mapNotNull { row -> row.releases.next?.let { HomeRelease.Volume(DiscoveryVolume(row, it)) } }
        val awaitedComing = awaited.filter { it.state == AwaitedState.ANNOUNCED }.map { HomeRelease.Awaited(it) }
        val today = LocalDate.now().toString()
        val upcoming = (nextVolumes + awaitedComing)
            .mapNotNull { release ->
                val date = release.date ?: return@mapNotNull null
                if (date == today || ReleaseDateText.isUpcoming(date)) release to ReleaseDateText.lastDay(date) else null
            }
            .sortedWith { a, b -> if (a.second != b.second) a.second.compareTo(b.second) else collator.compare(a.first.name, b.first.name) }
            .map { it.first }
        return withFavouriteAuthorsNews(recent.take(RELEASES_SHOWN) + upcoming.take(RELEASES_SHOWN), sources.announced, today, since)
    }

    suspend fun awaitOpening() {
        loading?.await() ?: loadOnAppear()
    }

    suspend fun loadOnAppear() {
        if (loaded || isLoading) return
        load()
    }

    suspend fun choose(suggestion: Suggestion, choice: DiscoveryChoice): Boolean {
        hold(suggestion)
        return try {
            when (choice) {
                is DiscoveryChoice.Add -> booksAdded[suggestion.id] = client.addBook(suggestion.shelfDraft(ReadingStatus.TO_READ).taken(choice.format, ReadingStatus.TO_READ, choice.hidden))
                is DiscoveryChoice.Await -> awaitedIds.getOrPut(suggestion.id) { mutableMapOf() }[choice.format] = client.awaitEdition(suggestion.awaitedDraft, choice.format)
                is DiscoveryChoice.AlreadyRead -> booksRead[suggestion.id] = client.addBook(suggestion.shelfDraft(ReadingStatus.READ).taken(choice.format, ReadingStatus.READ, choice.hidden))
                is DiscoveryChoice.Wish -> wishIds[suggestion.id] = client.wish(suggestion.shelfDraft(ReadingStatus.TO_READ).wished(choice.format))
                DiscoveryChoice.Unwish -> {
                    wishIds[suggestion.id]?.let { client.removeWish(it) }
                    wishIds.remove(suggestion.id)
                }
                DiscoveryChoice.UndoAdd -> {
                    booksAdded[suggestion.id]?.let { client.deleteBook(it) }
                    booksAdded.remove(suggestion.id)
                }
                is DiscoveryChoice.Unawait -> {
                    // Awaited here, or already when the line was read.
                    val id = awaitedIds[suggestion.id]?.get(choice.format) ?: if (suggestion.format == choice.format) suggestion.awaitedEditionId else null
                    id?.let { client.stopAwaiting(it) }
                    awaitedIds[suggestion.id]?.remove(choice.format)
                }
                DiscoveryChoice.UndoAlreadyRead -> {
                    booksRead[suggestion.id]?.let { client.deleteBook(it) }
                    booksRead.remove(suggestion.id)
                }
                // Black and white on the hero, held there until the reader leaves the page, when
                // it leaves the line (`releaseTaken`).
                DiscoveryChoice.NotInterested -> suggestion.chartKey?.let { client.dismissPopular(it) } ?: client.dismissSuggestion(suggestion.id, DismissalReason.NOT_INTERESTED)
                DiscoveryChoice.Reconsider -> suggestion.chartKey?.let { client.reconsiderPopular(it) } ?: client.reconsiderSuggestion(suggestion.id)
            }
            true
        } catch (error: Exception) {
            actionError = reportError(error)
            // Refused after the page had left: it is asked again.
            if (suggestion.chartKey != null) {
                if (popular.none { it.id == suggestion.id }) scope.launch { loadPopular() }
            } else if (discoveries?.suggestions.orEmpty().none { it.id == suggestion.id }) {
                scope.launch { loadDiscoveries() }
            }
            false
        }
    }

    suspend fun stopAwaiting(edition: AwaitedEdition) {
        try {
            client.stopAwaiting(edition.id)
        } catch (error: Exception) {
            reportError(error)
        }
    }

    suspend fun finish(book: Book) {
        try {
            client.finish(book.id)
        } catch (error: Exception) {
            actionError = reportError(error)
        }
    }

    /** The book just finished, sent to the friends picked under its stars. */
    suspend fun recommend(book: Book, friendIds: List<String>) {
        try {
            client.recommend(book.id, friendIds)
        } catch (error: Exception) {
            if (!isCancellation(error)) actionError = reportError(error)
        }
    }

    suspend fun recordPage(book: Book, page: Int?, status: ReadingStatus?): String? = try {
        client.recordPage(book.id, page, status)
        null
    } catch (error: Exception) {
        reportError(error)
    }

    suspend fun rate(book: Book, stars: Double) {
        try {
            client.rate(book.id, stars)
        } catch (error: Exception) {
            actionError = reportError(error)
        }
    }

    /**
     * The statistics page's reads, made the first time it opens rather than at launch: their
     * snapshots are read then, and kept in memory for the next opening.
     */
    val statistics: StatisticsViewModel by lazy { StatisticsViewModel(client, scope, caching) }

    init {
        if (caching) StatisticsViewModel.warm(scope)
    }

    companion object {
        private const val SEARCH_POLL_MILLIS = 5_000L
        private const val SEARCH_POLLS = 40
        private const val RELEASES_SHOWN = 10


        /**
         * Whether the month's selection is still to be made or on its way: none for this month, or one
         * being made elsewhere, which is waited on too. Not while the shelf is too small or unrated:
         * the server would refuse.
         */
        fun selectionIsDue(discoveries: MonthlyDiscoveries?, now: Instant = Instant.now()): Boolean {
            if (discoveries == null || discoveries.month != MonthlyDiscoveries.month(now)) return true
            return discoveries.status != MonthlyDiscoveries.Status.READY && discoveries.booksNeeded == 0 && !discoveries.needsRatings
        }
    }
}

/** The discoveries the Home shows: the month's, once chosen. */
val MonthlyDiscoveries.shownOnHome: List<Suggestion> get() = if (status == MonthlyDiscoveries.Status.READY) suggestions else emptyList()

fun MonthlyDiscoveries.doneMonth(today: Instant = Instant.now()): String? =
    if (status == MonthlyDiscoveries.Status.READY && suggestions.isEmpty() && month == MonthlyDiscoveries.month(today)) month else null

/**
 * The month, when nothing on the shelf is rated and so no selection is made: the carousel closes on
 * the page that asks for a rating. Not while books are missing too: they come first.
 */
val MonthlyDiscoveries.needsRatingsMonth: String?
    get() = if (needsRatings && booksNeeded == 0 && status != MonthlyDiscoveries.Status.READY) month else null

/**
 * How far a shelf just begun is from the month's selection, which takes a few books. Null once it
 * holds enough, and for an empty one, which its own welcome greets.
 */
val MonthlyDiscoveries.selectionGoal: SelectionGoal?
    get() = if (booksNeeded in 1 until booksRequired && status != MonthlyDiscoveries.Status.READY) {
        SelectionGoal(month, held = booksRequired - booksNeeded, required = booksRequired)
    } else {
        null
    }

/** The first cover the Home can wash its hero with. */
val Dashboard.leadCoverURL: String? get() = (reading + toRead + listOfNotNull(lastFinished)).firstNotNullOfOrNull { it.coverURL }

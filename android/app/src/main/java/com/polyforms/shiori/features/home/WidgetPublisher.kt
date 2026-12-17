package com.polyforms.shiori.features.home

import android.graphics.Bitmap
import androidx.glance.appwidget.GlanceAppWidgetManager
import coil3.SingletonImageLoader
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import com.google.firebase.auth.FirebaseAuth
import com.polyforms.shiori.features.discover.MonthlyDiscoveries
import com.polyforms.shiori.features.listening.AudiblePlayer
import com.polyforms.shiori.features.listening.AudiblePlayers
import com.polyforms.shiori.graphql.WidgetReadingYearQuery
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.AppScope
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.CoverImages
import com.polyforms.shiori.shared.GraphQLClient
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.Showcase
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import com.polyforms.shiori.widgets.*
import kotlinx.coroutines.*
import java.io.ByteArrayOutputStream
import java.time.LocalDate
import java.time.ZoneId

/** Only the authenticated app fetches covers. The launcher gets local JPEGs and display data. */
object WidgetPublisher {
    private var publishing: Job? = null
    private var audioTask: Job? = null

    /** Also runs when a widget action starts the process without an activity. */
    fun observeAccount(auth: FirebaseAuth) {
        var owner = auth.currentUser?.uid
        if (owner == null) AudiblePlayers.forgetAccount(AppContext.get())
        publish { if (WidgetFiles.clearPreviousAccount()) reloadWidgets() }
        auth.addAuthStateListener {
            val next = it.currentUser?.uid
            if (owner == next) return@addAuthStateListener
            owner = next
            publishing?.cancel()
            audioTask?.cancel()
            AudiblePlayers.forgetAccount(AppContext.get())
            publish {
                WidgetFiles.clearPreviousAccount()
                reloadWidgets()
            }
        }
    }

    private fun publish(block: suspend () -> Unit) = AppScope.launch(Dispatchers.IO) {
        try {
            block()
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            reportError(error)
        }
    }

    fun refresh(dashboard: Dashboard, dashboardAt: Long?, releases: List<HomeRelease>, discoveries: MonthlyDiscoveries?, owner: String) {
        if (owner != WidgetFiles.reader || Showcase.isOn) return
        publishing?.cancel()
        publishing = publish {
            delay(300)
            val manager = GlanceAppWidgetManager(AppContext.get())
            val installed = ShelfKind.entries.filter { manager.getGlanceIds(it.widget().javaClass).isNotEmpty() }
            val overview = ShelfKind.OVERVIEW in installed
            val stats = ShelfKind.STATISTICS in installed || overview
            val urls = mutableMapOf<String, String>()
            fun tile(book: Book, id: String = book.id): WidgetBook {
                book.coverURL?.let { urls[id] = it }
                return WidgetBook(id, book.title, book.authorLine, book.currentPage, book.pageCount,
                    book.pageProgress ?: book.listeningProgress, asin = book.audibleAsin)
            }

            val today = LocalDate.now()
            val dated = releases.mapNotNull { release ->
                val date = release.date?.takeIf { it.length == 10 } ?: return@mapNotNull null
                if (!runCatching { LocalDate.parse(date) >= today }.getOrDefault(false)) return@mapNotNull null
                val book = releaseTile(release)
                val item = tile(book, release.id).copy(date = date)
                val series = book.series
                if (series?.volume != null) item.copy(title = series.name, subtitle = L("Tome %lld", series.volume)) else item
            }.sortedBy { it.date }
            val latest = dashboard.reading.firstOrNull()
            val audio = latest?.takeIf { it.format == BookFormat.AUDIOBOOK }?.let {
                val duration = (it.durationMinutes ?: 0) * 60.0
                WidgetAudio(tile(it), elapsed = duration * (it.listeningProgress ?: 0) / 100, duration = duration)
            }
            var shelf = WidgetShelf(
                dashboardAt = dashboardAt,
                reading = if (latest != null && audio == null) listOf(tile(latest)) else emptyList(),
                audio = audio,
                pile = dashboard.toRead.map { tile(it) },
                pileCount = dashboard.toReadCount,
                releases = dated,
                discoveryMonth = discoveries?.month.orEmpty(),
                discoveries = discoveries?.suggestions.orEmpty().take(5).map { tile(it.cover, it.id).copy(reason = it.reason) },
                year = dashboard.currentYear,
                read = dashboard.readThisYear,
                pages = dashboard.pagesThisYear,
                hours = dashboard.hoursThisYear,
            )
            if (stats && shelf.read > 0) {
                try {
                    val data = GraphQLClient.fetch(WidgetReadingYearQuery(ZoneId.systemDefault().id)).dashboard
                    if (data.currentYear == shelf.year) {
                        shelf = shelf.copy(months = data.booksPerMonth, finished = data.recentFinishes.map { item ->
                            item.coverUrl?.let { urls[item.id] = it }
                            WidgetBook(item.id, item.title)
                        })
                    }
                } catch (error: Exception) {
                    if (isCancellation(error)) throw error
                    reportError(error)
                    val last = WidgetFiles.snapshot()?.shelf
                    if (last != null && last.year == shelf.year && last.read == shelf.read) {
                        shelf = shelf.copy(months = last.months, finished = last.finished)
                    }
                }
            }

            val requested = buildList {
                if (ShelfKind.READING in installed || overview) {
                    addAll(shelf.reading)
                    audio?.let { add(it.book) }
                }
                if (ShelfKind.PILE in installed || overview) addAll(shelf.pile)
                if (overview) addAll(shelf.discoveries)
                if (ShelfKind.RELEASES in installed) addAll(shelf.releases.take(10))
                if (stats) addAll(shelf.finished)
            }.mapTo(mutableSetOf()) { it.id }
            val small = shelf.finished.mapTo(mutableSetOf()) { it.id }
            val pictures = mutableMapOf<String, ByteArray>()
            for (batch in urls.entries.chunked(4)) {
                coroutineScope {
                    batch.map { (id, url) ->
                        async { id to thumbnail(url, if (id in small) 96 else 300, id in requested) }
                    }.awaitAll().forEach { (id, bytes) -> if (bytes != null) pictures[id] = bytes }
                }
            }
            currentCoroutineContext().ensureActive()
            WidgetFiles.save(owner, pictures) { WidgetSnapshot(owner, shelf, it?.player) }
            reloadWidgets()
        }
    }

    fun publishAudio(player: AudiblePlayer) {
        if (!AudiblePlayers.isAppPlayer(player) || Showcase.isOn || player.isShowingPreview) return
        val owner = WidgetFiles.reader ?: return
        val title = player.title
        val progress = player.progress
        val audio = title?.let {
            WidgetAudio(
                book = WidgetBook(it.bookID ?: it.asin, it.title, it.subtitle.orEmpty(), asin = it.asin),
                playing = player.isPlaying && player.phase == AudiblePlayer.Phase.Ready,
                elapsed = progress.elapsed,
                duration = progress.duration,
                listenedAt = player.widgetActivity,
                updated = System.currentTimeMillis(),
            )
        }
        audioTask?.cancel()
        audioTask = publish {
            val pictures = mutableMapOf<String, ByteArray>()
            if (audio != null && title?.coverURL != null && !WidgetFiles.hasCover(owner, audio.book.id)) {
                val manager = GlanceAppWidgetManager(AppContext.get())
                val installed = manager.getGlanceIds(ReadingWidget::class.java).isNotEmpty() ||
                    manager.getGlanceIds(OverviewWidget::class.java).isNotEmpty()
                thumbnail(title.coverURL, 300, installed)?.let { pictures[audio.book.id] = it }
            }
            WidgetFiles.save(owner, pictures) { previous ->
                previous?.copy(player = audio) ?: audio?.listenedAt?.let { WidgetSnapshot(owner, WidgetShelf(), audio) }
            }
            reloadWidgets(ShelfKind.READING, ShelfKind.OVERVIEW)
        }
    }

    private suspend fun thumbnail(url: String, size: Int, network: Boolean): ByteArray? {
        val context = AppContext.get()
        val request = ImageRequest.Builder(context).data(url).diskCacheKey(CoverImages.key(url))
            .size(size).allowHardware(false)
            .apply { if (!network) networkCachePolicy(CachePolicy.DISABLED) }
            .build()
        val image = (SingletonImageLoader.get(context).execute(request) as? SuccessResult)?.image ?: return null
        val bitmap = image.toBitmap()
        val scale = size.toFloat() / maxOf(bitmap.width, bitmap.height)
        val scaled = if (scale >= 1) bitmap else Bitmap.createScaledBitmap(
            bitmap, maxOf(1, (bitmap.width * scale).toInt()), maxOf(1, (bitmap.height * scale).toInt()), true,
        )
        return ByteArrayOutputStream().use { out ->
            if (scaled.compress(Bitmap.CompressFormat.JPEG, 82, out)) out.toByteArray() else null
        }
    }
}

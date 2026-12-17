package com.polyforms.shiori.features.listening

import android.util.Base64
import com.apollographql.apollo.api.Optional
import com.polyforms.shiori.features.home.asBook
import com.polyforms.shiori.graphql.AudibleWidevineKeyMutation
import com.polyforms.shiori.graphql.ListeningQueueQuery
import com.polyforms.shiori.graphql.OrderListeningMutation
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.Showcase
import java.time.ZoneId
import com.polyforms.shiori.graphql.SaveAudiblePositionMutation
import com.polyforms.shiori.graphql.StartAudibleWidevinePlaybackMutation
import com.polyforms.shiori.shared.GraphQLClient
import com.polyforms.shiori.shared.parseISO8601
import kotlin.math.max

/**
 * The Audible player's three calls. A licence and a content key are Audible's; a saved position
 * also moves the book on the server (under way, progress, read at the end), which the player
 * announces itself, sparingly ([ListeningLibraryNotice]), rather than at every save.
 */
object ListeningApi {
    /**
     * A licence for one title. `offline` asks for a download licence, whose key the phone may
     * keep: the title then plays with no network.
     */
    suspend fun start(asin: String, offline: Boolean): Playback {
        val playback = GraphQLClient.perform(
            StartAudibleWidevinePlaybackMutation(asin, Optional.present(offline)),
            changesLibrary = false,
        ).startAudiblePlayback
        if (!playback.streamUrl.startsWith("https://")) throw ListeningError.UnreadableLicence()
        return Playback(
            asin = playback.asin,
            contentReference = playback.contentReference,
            streamURL = playback.streamUrl,
            duration = playback.durationMs / 1000.0,
            chapters = playback.chapters.map { ListeningChapter(it.title, it.startMs / 1000.0, it.lengthMs / 1000.0) },
            resumeAt = playback.position?.let { it.positionMs / 1000.0 },
            resumeSavedAt = playback.position?.let { parseISO8601(it.savedAt) },
        )
    }

    /**
     * The licence for a Widevine key request. `offline` asks for one the phone may keep, for a
     * title started with a download licence.
     */
    suspend fun contentKey(asin: String, request: ByteArray, offline: Boolean): ByteArray {
        val data = GraphQLClient.perform(
            AudibleWidevineKeyMutation(asin, Base64.encodeToString(request, Base64.NO_WRAP), Optional.present(offline)),
            changesLibrary = false,
        )
        return runCatching { Base64.decode(data.audibleWidevineKey, Base64.DEFAULT) }.getOrNull()
            ?.takeIf { it.isNotEmpty() } ?: throw ListeningError.UnreadableKey()
    }

    suspend fun savePosition(asin: String, contentReference: String, position: Double) {
        GraphQLClient.perform(
            SaveAudiblePositionMutation(asin, contentReference, (max(0.0, position) * 1000).coerceAtMost(Int.MAX_VALUE.toDouble()).toInt()),
            changesLibrary = false,
        )
    }

    /** "En cours" in the order the reader dragged it in the player; a book of the pile among them keeps its status. */
    suspend fun order(bookIds: List<String>) {
        GraphQLClient.perform(OrderListeningMutation(bookIds))
    }

    /** "En cours" in the order the reader listens in, then the pile, the last one shelved first. */
    suspend fun queue(): List<Book> {
        if (Showcase.isOn) {
            val dashboard = com.polyforms.shiori.DebugFixtures.dashboard
            return dashboard.reading + dashboard.toRead
        }
        val dashboard = GraphQLClient.fetch(ListeningQueueQuery(ZoneId.systemDefault().id)).dashboard
        return dashboard.listening.map { it.dashboardBookCard.asBook(ReadingStatus.READING) } +
            dashboard.toRead.map { it.dashboardBookCard.asBook(ReadingStatus.TO_READ) }
    }
}

sealed class ListeningError(message: String) : Exception(message) {
    class UnreadableLicence : ListeningError("unreadable licence")
    class UnreadableKey : ListeningError("unreadable key")
}

// This file is the app's Media3 integration: a forwarding player for the session and Widevine
// DRM, both marked unstable by Media3, so the whole file opts in.
@file:OptIn(UnstableApi::class)

package com.polyforms.shiori.features.listening

import android.content.ComponentName
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.ConnectivityManager
import android.net.Network
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.drm.DefaultDrmSessionManager
import androidx.media3.exoplayer.drm.ExoMediaDrm
import androidx.media3.exoplayer.drm.FrameworkMediaDrm
import androidx.media3.exoplayer.drm.HttpMediaDrmCallback
import androidx.media3.exoplayer.drm.MediaDrmCallback
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.polyforms.shiori.features.home.WidgetPublisher
import com.polyforms.shiori.shared.ApiError
import com.polyforms.shiori.shared.DataChange
import com.polyforms.shiori.shared.DataChanges
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException
import java.time.Duration
import java.time.Instant
import java.util.UUID
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * The Audible player: one title at a time, for the whole app.
 *
 * It plays the Widevine stream the server's licence names with Media3, as it is — the key is
 * asked through the server, which keeps the device credentials, and nothing is ever decrypted
 * outside Android's own DRM. It keeps playing with the screen locked, answers the notification,
 * the lock screen and a headset (its media session, held by [PlaybackService]), resumes where the
 * reader stopped on any Audible player, and saves the position back to Audible while it plays.
 *
 * A cut shows as a wait for the network, which takes the listening up again by itself, and a
 * position saved offline waits on the phone until Audible can have it.
 *
 * Created once for the app ([AudiblePlayers]) and handed down through [LocalAudiblePlayer]; no
 * view reads a shared instance.
 */
class AudiblePlayer(
    context: Context?,
    private val client: ListeningClient = ListeningClient.live,
    restoresLastTitle: Boolean = false,
    store: KeyValueStore = context?.let { KeyValueStore.Preferences(it) } ?: KeyValueStore.InMemory(),
) {
    sealed interface Phase {
        /** The licence is being asked for, or the stream is buffering its start. */
        data object Loading : Phase
        data object Ready : Phase

        /**
         * No network, and nothing on the phone to play from here: the listening starts again by
         * itself once the network is back.
         */
        data object Waiting : Phase

        /** Amazon refused or the stream failed: the message says which. */
        data class Failed(val message: String) : Phase
    }

    /** What is being listened to. Null when nothing is: the accessory is gone. */
    var title by mutableStateOf<ListeningTitle?>(null)
        private set
    var phase by mutableStateOf<Phase>(Phase.Loading)
        private set
    /** Sound is coming out: the player plays, not merely asked to. */
    var isPlaying by mutableStateOf(false)
        private set

    /** Asked to play but waiting for data: the button shows the loader, never a pause over silence. */
    var isBuffering by mutableStateOf(false)
        private set
    var elapsed by mutableStateOf(0.0)
        private set
    var duration by mutableStateOf(0.0)
        private set
    var chapters by mutableStateOf<List<ListeningChapter>>(emptyList())
        private set

    /** When the sleep timer pauses the player, and what it was set to. */
    var sleepTimer by mutableStateOf<SleepTimer?>(null)
        private set

    val progress: ListeningProgress get() = ListeningProgress(elapsed, duration, chapters)

    private val context = context?.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val positions = ListeningPositions(store)
    private val lastTitle = LastListenedTitle(store)
    /** The order the reader gave "À suivre", kept on the phone. */
    private val queueOrder = ListeningQueueOrder(store)
    private var isOnline = true

    /**
     * Whether the reader wants the listening to play: set by play, cleared by pause, an
     * interruption or unplugged headphones. A stream rebuilt while it is set — the network back, a
     * failed stream, a licence asked again — plays as soon as it is ready; one rebuilt while it is
     * clear waits, paused, for the reader.
     */
    private var resumesOnReconnect = true

    /** When the current load started: a play after a load that hung rebuilds it. */
    private var loadingSince = Instant.now()
    private var waitingRetryJob: Job? = null

    /** Shown by [showPreview], with no stream behind it: nothing to rebuild. */
    internal var isShowingPreview = false
        private set

    /** Watches, after each play, that the sound really comes. */
    private var watchdogJob: Job? = null

    /** When the watchdog was armed, and when the clock last moved while playing. */
    private var watchedSince = Instant.now()
    private var lastProgressAt = Instant.EPOCH
    private var lastTickPosition = -1.0

    /** The clock that moves [elapsed], at the pace [tickSeconds] gives, and the pace it runs at. */
    private var clockJob: Job? = null
    private var clockPace: Long? = null
    private var periodicSaveJob: Job? = null
    private var isInBackground = false
    private var isFullPlayerVisible = false

    /** The silences since the sound last came or the reader last asked: the second gives up. */
    private val silentPlays = SilentPlays()

    /**
     * Whether [elapsed] is where the reader stands in this title: false from a play until the
     * stream or the phone says where to start. A rebuild before then must not start the title at
     * 0, nor save it there.
     */
    private var isPositionKnown = false
    private var playback: Playback? = null
    private var lastSaved: Double? = null
    /** When a sent position reloads Accueil and the lists: see the type. */
    private val libraryNotice = ListeningLibraryNotice()
    private var sleepJob: Job? = null

    /**
     * The timer last set and when it paused the player: a headset press or a shake soon after
     * takes the listening up for as long again, from where the fade began.
     */
    private var lastSleepTimer: SleepTimer? = null
    private var sleptAt: Instant? = null
    private var startJob: Job? = null
    private var seekSaveJob: Job? = null

    /**
     * The stream once played: a failure after that is an expired signed link rather than a
     * refusal, and asking for a fresh licence fixes it once.
     */
    private var hasPlayed = false
    private var widgetSkip = 0.0
    internal var widgetActivity: Long? = null
        private set
    private var hasRetried = false
    private var controller: ListenableFuture<MediaController>? = null

    /** Media3's player, built the first time a title is opened: a preview never needs one. */
    private val exo: ExoPlayer by lazy { buildPlayer() }
    private var exoBuilt = false

    init {
        if (this.context != null) {
            observeNetwork()
            observeApp()
            if (restoresLastTitle) lastTitle.value?.let(::prepare)
        }
    }

    /**
     * The title back, paused where it stopped: its licence is asked as for a play, but nothing
     * starts until the reader asks.
     */
    private fun prepare(title: ListeningTitle) {
        this.title = title
        widgetActivity = null
        widgetSkip = 0.0
        phase = Phase.Loading
        loadingSince = Instant.now()
        resumesOnReconnect = false
        isPositionKnown = false
        start(null)
    }

    /**
     * The full-screen player opened or closed: the clock ticks every second only while it shows,
     * and slows down for the pill, which counts in minutes.
     */
    fun setFullPlayerVisible(visible: Boolean) {
        if (isFullPlayerVisible == visible) return
        isFullPlayerVisible = visible
        if (visible) syncElapsed()
        updateClock()
    }

    /**
     * Where the stream stands right now: between two ticks, or in the background where nothing
     * ticks, [elapsed] is behind it. A title that is over keeps the end [finished] gave it.
     */
    private fun syncElapsed() {
        if (phase != Phase.Ready || !exoBuilt || isShowingPreview) return
        if (exo.mediaItemCount == 0 || exo.playbackState == Player.STATE_ENDED) return
        val seconds = max(0L, exo.currentPosition) / 1000.0
        elapsed = if (duration > 0) min(seconds, duration) else seconds
    }

    // Commands

    /**
     * Play a title, from where the reader stopped on any Audible player. The accessory shows it
     * at once, with a loader, while the licence is asked.
     */
    fun play(title: ListeningTitle, fromStart: Boolean = false) {
        if (title.asin == this.title?.asin && phase != Phase.Loading && phase !is Phase.Failed) {
            if (fromStart) seek(0.0)
            resume()
            return
        }
        saveNow()
        teardownStream()
        this.title = title
        widgetActivity = null
        widgetSkip = 0.0
        lastTitle.value = title
        phase = Phase.Loading
        elapsed = 0.0
        duration = 0.0
        chapters = emptyList()
        hasPlayed = false
        hasRetried = false
        resumesOnReconnect = true
        isShowingPreview = false
        loadingSince = Instant.now()
        lastSaved = null
        isPositionKnown = false
        start(if (fromStart) 0.0 else null)
        silentPlays.readerAskedToPlay()
        armPlayWatchdog()
    }

    fun togglePlayPause() {
        if (isPlaying || isBuffering) pause() else resume()
    }

    /**
     * Play, from whatever state the player is in, and never after a network call. Ready, it plays
     * at once. A stream lost while paused — a wait for the network, a failed stream, a load that
     * never ended — is rebuilt from where it stopped and plays as soon as it is ready. Only a
     * title with no network at all waits for it, and the accessory says so.
     */
    fun resume() {
        val title = title ?: return
        if (isShowingPreview) {
            isPlaying = true
            return
        }
        if (phase is Phase.Failed) {
            this.title = null
            play(title)
            return
        }
        resumesOnReconnect = true
        silentPlays.readerAskedToPlay()
        if (phase == Phase.Ready && exoBuilt && exo.playbackState != Player.STATE_IDLE) {
            exo.play()
            armPlayWatchdog()
            return
        }
        isPlaying = true
        when {
            // On its way: it plays once ready.
            phase == Phase.Loading && Duration.between(loadingSince, Instant.now()).seconds < STUCK_LOAD -> Unit
            // Nothing to play from here: the network's return plays it.
            phase == Phase.Waiting && !isOnline -> Unit
            else -> rebuild()
        }
        armPlayWatchdog()
    }

    /** Pause, at once. The position is kept on the phone and sent in the background: nothing here waits on the network. */
    fun pause() {
        resumesOnReconnect = false
        watchdogJob?.cancel()
        isBuffering = false
        if (exoBuilt) exo.pause()
        if (phase != Phase.Ready) isPlaying = false
        if (phase == Phase.Waiting) WidgetPublisher.publishAudio(this)
        saveNow()
    }

    /** On a cold start the licence supplies the position to skip from. */
    fun skipFromWidget(title: ListeningTitle, seconds: Double) {
        if (this.title == null) {
            lastTitle.value = title
            prepare(title)
        }
        if (this.title?.asin != title.asin) return
        if (phase == Phase.Loading) widgetSkip += seconds else skip(seconds)
    }

    fun skip(seconds: Double) {
        syncElapsed()
        seek(elapsed + seconds)
    }

    fun previousChapter() {
        syncElapsed()
        seek(progress.previousChapterStart)
    }

    fun nextChapter() {
        syncElapsed()
        progress.nextChapterStart?.let(::seek)
    }

    /**
     * Move to a position. The bar slides there at once, and Audible hears of it once the taps
     * have settled, not once per tap.
     */
    fun seek(seconds: Double) {
        if (phase != Phase.Ready && !(phase == Phase.Waiting && duration > 0)) return
        val target = min(max(0.0, seconds), max(0.0, duration - 1))
        isPositionKnown = true
        elapsed = target
        widgetActivity = System.currentTimeMillis()
        WidgetPublisher.publishAudio(this)
        if (phase == Phase.Waiting) return
        if (exoBuilt) exo.seekTo((target * 1000).toLong())
        seekSaveJob?.cancel()
        seekSaveJob = scope.launch {
            delay((SEEK_SAVE_DELAY * 1000).toLong())
            saveNow()
        }
    }

    /**
     * What follows the title playing, in the order the player will take it: the queue the
     * full-screen player lists.
     */
    suspend fun upNext(): List<ListeningQueueEntry> = title?.asin?.let { queue(after = it) } ?: emptyList()

    /**
     * The queue the server answers, in the order the reader gave it on this phone; an order the
     * server has not taken yet is sent again first.
     */
    private suspend fun queue(after: String): List<ListeningQueueEntry> {
        val pending = queueOrder.pending
        if (pending != null && runCatching { client.order(pending) }.isSuccess) queueOrder.setPending(null)
        return queueOrder.applied(client.queue(after))
    }

    /**
     * The queue as the reader dragged it: kept on the phone at once, so it holds offline and across
     * launches, and "En cours" on the server, the title playing first, then the queue's titles under
     * way; a title of the pile keeps its status. Sent again at the next look at the queue if it fails.
     */
    suspend fun reorder(entries: List<ListeningQueueEntry>) {
        queueOrder.save(entries)
        // The title playing leads "En cours": the queue is what comes after it, and a book the order
        // leaves out falls to the end.
        val queued = ListeningQueueOrder.readingPart(entries).mapNotNull { it.title.bookID }
        val bookIds = title?.bookID?.let { playing -> listOf(playing) + queued.filter { it != playing } } ?: queued
        queueOrder.setPending(bookIds)
        if (runCatching { client.order(bookIds) }.isSuccess) queueOrder.setPending(null)
    }

    /** A title played next, from its book's page or its cover's menu: first in the queue here too. */
    fun queuedNext(asin: String) = queueOrder.putFirst(asin)

    /**
     * Pause in `minutes`, or turn the timer off when that choice is the one set. Set while paused,
     * the timer starts the listening too: a reader who asks to fall asleep in 20 minutes means to
     * listen until then. Turned off, it leaves the listening as it is.
     */
    fun toggleSleepTimer(minutes: Int) {
        sleepJob?.cancel()
        if (sleepTimer?.minutes == minutes) {
            sleepTimer = null
            lastSleepTimer = null
            setVolume(1f)
            stopListeningForShakes()
            return
        }
        startSleepTimer(minutes)
        if (!isPlaying && !isBuffering) togglePlayPause()
    }

    private fun startSleepTimer(minutes: Int) {
        sleepJob?.cancel()
        setVolume(1f)
        sleptAt = null
        val timer = SleepTimer.starting(minutes, Instant.now())
        sleepTimer = timer
        lastSleepTimer = timer
        listenForShakes()
        sleepJob = scope.launch {
            // Full volume until the fade, then down to silence in small steps, and the pause
            // once it is reached. It runs with the screen locked too: the service keeps the
            // app alive while it plays.
            delay(max(0, Duration.between(Instant.now(), timer.fadeStartsAt).toMillis()))
            while (isActive && !timer.isOver(Instant.now())) {
                setVolume(timer.volume(Instant.now()))
                delay(FADE_STEP_MS)
            }
            sleepTimer = null
            sleptAt = Instant.now()
            pause()
            // The next listening starts at its usual volume.
            setVolume(1f)
            // Keep the accelerometer only while a shake can still restart the timer.
            delay(SLEEP_RESTART_WINDOW * 1000)
            stopListeningForShakes()
        }
    }

    /** Whether the sleep timer is fading the listening out right now. */
    val isSleepFading: Boolean get() = sleepTimer?.isFading(Instant.now()) ?: false

    /**
     * A headset press or a shake: the timer starts over for as long as it was set, at full
     * volume again, and a listening it just paused plays again. Pressed once the fade has begun,
     * the listening first goes back over what played while the volume fell
     * ([SleepTimer.rewind]). Answers whether it did anything.
     */
    fun restartSleepTimer(): Boolean {
        val now = Instant.now()
        sleepTimer?.let {
            rewindForRestart(it.rewind(now))
            startSleepTimer(it.minutes)
            return true
        }
        val timer = lastSleepTimer
        val sleptAt = sleptAt
        if (timer != null && sleptAt != null && Duration.between(sleptAt, now).seconds < SLEEP_RESTART_WINDOW) {
            rewindForRestart(timer.rewind(now))
            startSleepTimer(timer.minutes)
            resume()
            return true
        }
        return false
    }

    /**
     * Back by `seconds`, through the same seek as the skip buttons, so the saved position and
     * Audible follow; never before the chapter's start.
     */
    private fun rewindForRestart(seconds: Double) {
        if (seconds <= 0) return
        syncElapsed()
        val floor = progress.chapter?.start ?: 0.0
        seek(max(floor, elapsed - seconds))
    }

    internal fun forgetTitle() {
        playback = null
        widgetSkip = 0.0
        stop()
    }

    /** Stop listening: the position is saved and the accessory goes. */
    fun stop() {
        saveNow()
        sleepJob?.cancel()
        watchdogJob?.cancel()
        waitingRetryJob?.cancel()
        periodicSaveJob?.cancel()
        sleepTimer = null
        setVolume(1f)
        teardownStream()
        title = null
        lastTitle.value = null
        playback = null
        isPlaying = false
        isBuffering = false
        stopListeningForShakes()
        controller?.let(MediaController::releaseFuture)
        controller = null
        WidgetPublisher.publishAudio(this)
    }

    /**
     * Shows a title as if it were playing, with no stream behind it: for previews and captures,
     * where Widevine cannot run.
     */
    fun showPreview(title: ListeningTitle, playback: Playback, playing: Boolean = true) {
        this.title = title
        widgetActivity = null
        widgetSkip = 0.0
        this.playback = playback
        isShowingPreview = true
        phase = Phase.Ready
        duration = playback.duration
        chapters = playback.chapters
        elapsed = playback.resumeAt ?: 0.0
        isPlaying = playing
    }

    // Stream

    private fun start(position: Double?) {
        val title = title ?: return
        startJob?.cancel()
        startJob = scope.launch {
            try {
                // A licence that never answers is a network that does not work, whatever the
                // system says of it.
                val playback = withTimeoutOrNull(LICENCE_DEADLINE * 1000) { client.start(title.asin) }
                if (this@AudiblePlayer.title?.asin != title.asin) return@launch
                if (playback == null) {
                    waitForNetwork(position ?: positions.entry(title.asin)?.position)
                    return@launch
                }
                val resume = ListeningPositions.resume(playback.resumeAt, playback.resumeSavedAt, positions.entry(title.asin))
                open(playback, position ?: resume ?: 0.0)
            } catch (error: Throwable) {
                if (isCancellation(error)) throw error
                if (isConnectivityLoss(error) || !isOnline) {
                    waitForNetwork(position ?: positions.entry(title.asin)?.position)
                    return@launch
                }
                phase = Phase.Failed(message(error))
                reportError(error)
            }
        }
    }

    /**
     * No stream and no network: the title stays, its position too, and the listening starts
     * again by itself once the network is back.
     *
     * When the system says the network is there, no change of network will come to end the wait:
     * it is tried again every few seconds while the reader wants to listen.
     */
    private fun waitForNetwork(position: Double?) {
        teardownStream()
        position?.let {
            elapsed = it
            isPositionKnown = true
        }
        phase = Phase.Waiting
        isPlaying = resumesOnReconnect
        isBuffering = false
        WidgetPublisher.publishAudio(this)
        waitingRetryJob?.cancel()
        if (!isOnline) return
        waitingRetryJob = scope.launch {
            delay(WAITING_RETRY * 1000)
            if (phase == Phase.Waiting && isOnline && resumesOnReconnect) restart()
        }
    }

    /** The stream again, from where the reader stands, under a fresh licence: a rebuild the reader asks for may retry what an automatic one already tried. */
    private fun rebuild() {
        hasRetried = false
        restart()
    }

    /**
     * From [elapsed] once the position is known; before that, from where the reader stopped, as a
     * first play does — never from 0 for want of a position.
     */
    private fun restart() {
        waitingRetryJob?.cancel()
        teardownStream()
        phase = Phase.Loading
        loadingSince = Instant.now()
        start(if (isPositionKnown) elapsed else null)
    }

    private fun open(playback: Playback, position: Double) {
        val context = context ?: return
        val title = title ?: return
        this.playback = playback
        duration = playback.duration
        chapters = playback.chapters
        elapsed = position
        isPositionKnown = true
        lastSaved = position

        val item = MediaItem.Builder()
            .setMediaId(playback.asin)
            .setUri(playback.streamURL)
            .setMimeType(MimeTypes.APPLICATION_MPD)
            .setDrmConfiguration(MediaItem.DrmConfiguration.Builder(C.WIDEVINE_UUID).build())
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle(title.title)
                    .setArtist(title.subtitle)
                    .setArtworkUri(title.coverURL?.let(android.net.Uri::parse))
                    .setMediaType(MediaMetadata.MEDIA_TYPE_AUDIO_BOOK)
                    .build(),
            )
            .build()
        exo.setMediaItem(item, (position * 1000).toLong())
        exo.playWhenReady = resumesOnReconnect
        exo.prepare()
        // The session's service: the notification, the lock screen and a headset, and what
        // keeps the listening going once the app is behind.
        if (controller == null) {
            controller = MediaController.Builder(context, SessionToken(context, ComponentName(context, PlaybackService::class.java)))
                .buildAsync()
        }
    }

    /**
     * The book is over: its end is saved on Audible and on the book, which the server files as read —
     * and the audiobook started most recently among those under way follows, as the next episode
     * does.
     */
    private fun finished() {
        val playback = playback ?: return
        elapsed = duration
        saveNow()
        scope.launch {
            val next = runCatching { queue(after = playback.asin).firstOrNull()?.title }.getOrNull()
            if (this@AudiblePlayer.playback?.asin == playback.asin && next != null) play(next)
        }
    }

    private fun buildPlayer(): ExoPlayer {
        val context = checkNotNull(context)
        val drm = DefaultDrmSessionManager.Builder()
            .setUuidAndExoMediaDrmProvider(C.WIDEVINE_UUID, FrameworkMediaDrm.DEFAULT_PROVIDER)
            .build(WidevineKeys(client) { playback?.asin })
        val player = ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(context).setDrmSessionManagerProvider { drm })
            // Spoken word: the system ducks or pauses it as it does a podcast, and pulling the
            // headphones out pauses it.
            .setAudioAttributes(
                AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(),
                true,
            )
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .setSeekBackIncrementMs((SKIP_INTERVAL * 1000).toLong())
            .setSeekForwardIncrementMs((SKIP_INTERVAL * 1000).toLong())
            .build()
        player.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                when (state) {
                    Player.STATE_READY -> if (phase != Phase.Ready) {
                        if (duration <= 0 && player.duration != C.TIME_UNSET) duration = player.duration / 1000.0
                        phase = Phase.Ready
                        if (widgetSkip != 0.0) {
                            skip(widgetSkip)
                            widgetSkip = 0.0
                        } else WidgetPublisher.publishAudio(this@AudiblePlayer)
                    }
                    Player.STATE_ENDED -> finished()
                    else -> Unit
                }
                playingChanged(player)
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                // A call, another app, the headphones pulled out: the position follows, and a
                // stream rebuilt later must not start out loud on the speaker.
                if (!playWhenReady && reason != Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST) {
                    resumesOnReconnect = false
                    saveNow()
                }
                playingChanged(player)
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) = playingChanged(player)

            override fun onPlayerError(error: PlaybackException) = streamFailed(error)
        })
        exoBuilt = true
        return player
    }

    private fun playingChanged(player: Player) {
        readPlaying(player)
        updateClock()
        updatePeriodicSave()
    }

    private fun readPlaying(player: Player) {
        if (phase == Phase.Waiting) return
        val playing = player.isPlaying
        val buffering = player.playWhenReady && player.playbackState == Player.STATE_BUFFERING
        if (isPlaying == playing && isBuffering == buffering) return
        isPlaying = playing
        isBuffering = buffering
        if (playing) widgetActivity = System.currentTimeMillis()
        syncElapsed()
        WidgetPublisher.publishAudio(this)
        // A stall in the middle of a listening is watched as a play is: rebuilt if the sound does
        // not come back.
        if (buffering && resumesOnReconnect) armPlayWatchdog()
    }

    /**
     * Starts, paces or stops the clock for what is on screen: none while paused, nor in the
     * background once the sound came.
     */
    private fun updateClock() {
        val pace = tickSeconds(
            isPlaying = isPlaying && phase == Phase.Ready,
            hasPlayed = hasPlayed,
            isInBackground = isInBackground,
            isFullPlayerVisible = isFullPlayerVisible,
        )
        if (pace == clockPace) return
        clockPace = pace
        clockJob?.cancel()
        clockJob = pace?.let {
            scope.launch {
                while (isActive) {
                    delay(it * 1000)
                    tick(exo)
                }
            }
        }
    }

    /** The heartbeat of a playing title, apart from the clock: it saves in the background too. */
    private fun updatePeriodicSave() {
        if (!isPlaying) {
            periodicSaveJob?.cancel()
            return
        }
        if (periodicSaveJob?.isActive == true) return
        periodicSaveJob = scope.launch {
            while (isActive) {
                delay(SAVE_INTERVAL * 1000)
                if (!isPlaying) return@launch
                widgetActivity = System.currentTimeMillis()
                syncElapsed()
                WidgetPublisher.publishAudio(this@AudiblePlayer)
                saveNow(periodic = true)
            }
        }
    }

    /**
     * After a play, the sound must come. A player that stays silent — a stream whose signed links
     * expired during a long pause, a stream stalled for good, a key never answered — is rebuilt in
     * place from where it stopped: what a relaunch of the app did by hand. A second silence in a
     * row gives up and says so, and a tap tries again.
     */
    private fun armPlayWatchdog() {
        watchdogJob?.cancel()
        watchedSince = Instant.now()
        // From where the stream stands: only a move from here is sound.
        if (exoBuilt) lastTickPosition = exo.currentPosition / 1000.0
        watchdogJob = scope.launch {
            while (isActive) {
                delay(1000)
                if (!resumesOnReconnect) return@launch
                // The clock may be slow, or stopped: the watch reads the stream itself.
                if (phase == Phase.Ready && exoBuilt) noteProgress(exo)
                when (phase) {
                    Phase.Waiting, is Phase.Failed -> return@launch
                    Phase.Ready -> if (exoBuilt && exo.isPlaying && lastProgressAt.isAfter(watchedSince)) {
                        silentPlays.soundCame()
                        return@launch
                    }
                    Phase.Loading -> Unit
                }
                val limit = if (phase == Phase.Ready) SILENT_PLAY_LIMIT else LICENCE_DEADLINE + SILENT_PLAY_LIMIT
                val since = maxOf(watchedSince, loadingSince, lastProgressAt)
                if (Duration.between(since, Instant.now()).seconds < limit) continue
                silentPlay()
                return@launch
            }
        }
    }

    private fun silentPlay() {
        val state = if (exoBuilt) "playbackState=${exo.playbackState} playWhenReady=${exo.playWhenReady} " +
            "suppression=${exo.playbackSuppressionReason} error=${exo.playerError?.errorCodeName}" else "no player"
        syncElapsed()
        val answer = silentPlays.silence()
        reportError(SilentPlay("phase=$phase $state online=$isOnline silences=${silentPlays.count} answer=$answer"))
        if (answer == SilentPlays.Answer.GIVE_UP) {
            teardownStream()
            isPlaying = false
            isBuffering = false
            phase = Phase.Failed(L("Lecture impossible"))
            return
        }
        hasRetried = false
        restart()
        armPlayWatchdog()
    }

    private fun streamFailed(error: PlaybackException) {
        // A failed stream keeps its position: the rebuild starts from there, not from the last tick.
        syncElapsed()
        // The network went: wait for it rather than give up.
        if (!isOnline || isConnectivityLoss(error)) {
            waitForNetwork(if (isPositionKnown) elapsed else null)
            return
        }
        // The signed link expires: a stream that played once is asked again, from where it
        // stopped, before giving up.
        if (hasPlayed && !hasRetried) {
            hasRetried = true
            restart()
            return
        }
        isPlaying = false
        isBuffering = false
        phase = Phase.Failed(L("Lecture impossible"))
        reportError(error)
    }

    private fun teardownStream() {
        startJob?.cancel()
        if (!exoBuilt) return
        exo.pause()
        exo.stop()
        exo.clearMediaItems()
    }

    private fun setVolume(volume: Float) {
        if (exoBuilt) exo.volume = volume
    }

    private fun message(error: Throwable): String = when ((error as? ApiError)?.domainCode) {
        "AUDIBLE_LICENSE_DENIED" -> L("Audible refuse la lecture")
        "AUDIBLE_NOT_CONNECTED" -> L("Compte Audible déconnecté")
        else -> L("Lecture impossible")
    }

    // Position

    /**
     * Save the position, if it moved since the last save: on the phone first, then on Audible.
     * One Audible cannot have yet waits on the phone and goes once the network is back.
     */
    private fun saveNow(periodic: Boolean = false) {
        val playback = playback ?: return
        if (phase != Phase.Ready && phase != Phase.Waiting) return
        // Not yet where the reader stands: saving would put them back at 0.
        if (!isPositionKnown) return
        syncElapsed()
        val position = elapsed
        lastSaved?.let { if (abs(it - position) < 1) return }
        lastSaved = position
        val savedAt = Instant.now()
        positions.record(playback.asin, position, playback.contentReference, savedAt)
        if (!isOnline) return
        // The server moves the book with the position: Accueil hears of it when the reader
        // stops, not at every periodic save.
        val announces = libraryNotice.shouldAnnounce(playback.asin, position, duration, periodic)
        send(playback.asin, playback.contentReference, position, savedAt, announcing = announces)
    }

    /**
     * With [announcing], the lists reload once the server has the position, and so has moved the
     * book with it: the title's book is named when the player knows it, so a list that holds it
     * can patch that row.
     */
    private fun send(
        asin: String,
        contentReference: String,
        position: Double,
        savedAt: Instant,
        announcing: Boolean = false,
    ) {
        val book = title?.bookID?.let { DataChange.BookChange(it) }
        scope.launch {
            try {
                client.savePosition(asin, contentReference, position)
                positions.markSent(asin, savedAt)
                if (announcing) DataChanges.post(book)
            } catch (error: Throwable) {
                if (isCancellation(error)) throw error
                reportError(error)
            }
        }
    }

    /** Every position saved with no network, now that there is one. */
    private fun sendPendingPositions() {
        positions.pending().forEach { (asin, entry) ->
            send(asin, entry.contentReference, entry.position, Instant.ofEpochMilli(entry.savedAt))
        }
    }

    private fun tick(player: Player) {
        if (phase != Phase.Ready || player.playbackState == Player.STATE_IDLE) return
        syncElapsed()
        noteProgress(player)
        // The first tick of sound sends the position at once: the server takes the book off the
        // pile with it, and Accueil hears of it then, not minutes later. The clock then slows to what is on screen.
        if (player.isPlaying && !hasPlayed) {
            hasPlayed = true
            lastSaved = null
            saveNow()
        }
        updateClock()
    }

    /** The sound is moving: what the watchdog waits for. */
    private fun noteProgress(player: Player) {
        val position = player.currentPosition / 1000.0
        if (player.isPlaying && abs(position - lastTickPosition) > 0.1) lastProgressAt = Instant.now()
        lastTickPosition = position
    }

    // Observation

    /**
     * The network, as the system sees it: its return sends the positions that waited and takes a
     * waiting listening up again.
     */
    private fun observeNetwork() {
        val manager = context?.getSystemService(ConnectivityManager::class.java) ?: return
        isOnline = manager.activeNetwork != null
        runCatching {
            manager.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    scope.launch { networkChanged(true) }
                }

                override fun onLost(network: Network) {
                    scope.launch { networkChanged(false) }
                }
            })
        }
    }

    private fun networkChanged(online: Boolean) {
        if (isOnline == online) return
        isOnline = online
        if (!online) return
        sendPendingPositions()
        if (phase == Phase.Waiting) restart()
    }

    private fun observeApp() {
        isInBackground = !ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
        ProcessLifecycleOwner.get().lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStop(owner: LifecycleOwner) {
                isInBackground = true
                saveNow()
                updateClock()
            }

            override fun onStart(owner: LifecycleOwner) {
                isInBackground = false
                syncElapsed()
                updateClock()
                if (isOnline) sendPendingPositions()
                // Back in the foreground: a wait the reader wants ended is tried again.
                if (phase == Phase.Waiting && resumesOnReconnect) restart()
            }
        })
    }

    // A shake, as in Audible's own app: the sleep timer starts over.

    private var shakes: SensorEventListener? = null

    private fun listenForShakes() {
        if (shakes != null) return
        val manager = context?.getSystemService(SensorManager::class.java) ?: return
        val sensor = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        var lastShake = 0L
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val (x, y, z) = event.values
                val force = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
                val now = System.currentTimeMillis()
                if (force < SHAKE_FORCE || now - lastShake < 1000) return
                lastShake = now
                // Nothing left to restart: the phone is no longer listened to.
                if (!restartSleepTimer()) stopListeningForShakes()
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }
        shakes = listener
        manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
    }

    private fun stopListeningForShakes() {
        shakes?.let { context?.getSystemService(SensorManager::class.java)?.unregisterListener(it) }
        shakes = null
    }

    // The media session

    /**
     * The player as the notification, the lock screen and a headset drive it: their commands go
     * through this player's own, so a position is saved and the sleep timer answers as it does
     * to a touch in the app. A headset's double and triple press are the chapters, as Audible
     * does.
     */
    val sessionPlayer: Player by lazy {
        object : ForwardingPlayer(exo) {
            override fun play() = playFromHeadset()

            // Some headsets send a pause rather than a toggle: while the timer fades the
            // listening out, it gives it its minutes back.
            override fun pause() {
                if (isSleepFading) restartSleepTimer() else this@AudiblePlayer.pause()
            }

            override fun setPlayWhenReady(playWhenReady: Boolean) = if (playWhenReady) play() else pause()
            override fun seekTo(positionMs: Long) = seek(positionMs / 1000.0)
            override fun seekBack() = skip(-SKIP_INTERVAL)
            override fun seekForward() = skip(SKIP_INTERVAL)
            override fun seekToNext() = nextChapter()
            override fun seekToNextMediaItem() = nextChapter()
            override fun seekToPrevious() = previousChapter()
            override fun seekToPreviousMediaItem() = previousChapter()
            override fun stop() = this@AudiblePlayer.stop()

            override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands().buildUpon()
                .addAll(Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_PREVIOUS)
                .build()

            override fun isCommandAvailable(command: Int): Boolean =
                command == Player.COMMAND_SEEK_TO_NEXT || command == Player.COMMAND_SEEK_TO_PREVIOUS || super.isCommandAvailable(command)
        }
    }

    /**
     * A headset's play: the listening plays, and a running timer starts over for as long as it
     * was set.
     */
    private fun playFromHeadset() {
        restartSleepTimer()
        if (!isPlaying && !isBuffering) togglePlayPause()
    }

    companion object {
        /** The step of the ±30 s buttons, the notification's included. */
        const val SKIP_INTERVAL = 30.0

        /**
         * How often a playing title saves its position on Audible, in seconds. A start, a pause, a
         * seek, a return to the background and the end already save at once: a shorter heartbeat
         * would only keep the radio awake through a long listening.
         */
        const val SAVE_INTERVAL = 300L

        /**
         * How often the player wakes to move its clock, in seconds, or null when nothing needs it:
         * paused, or in the background once the first sound was told.
         */
        fun tickSeconds(isPlaying: Boolean, hasPlayed: Boolean, isInBackground: Boolean, isFullPlayerVisible: Boolean): Long? = when {
            !isPlaying -> null
            !hasPlayed -> 1
            isInBackground -> null
            isFullPlayerVisible -> 1
            else -> 15
        }

        /** How long the licence may take, in seconds, before the player shows the wait for the network. */
        const val LICENCE_DEADLINE = 20L

        /** A load that has not ended after this long, in seconds, is rebuilt by a play. */
        const val STUCK_LOAD = 10L

        /** How often a wait for the network is tried again while the system says it is there, in seconds. */
        const val WAITING_RETRY = 10L

        /** How long a ready player may take to make sound, in seconds, before it is rebuilt. */
        const val SILENT_PLAY_LIMIT = 8L

        /** The sleep timer's choices, in minutes. */
        val SLEEP_CHOICES = listOf(15, 20, 30)

        /** How long after the timer paused that a press or a shake still restarts it, in seconds. */
        const val SLEEP_RESTART_WINDOW = 30 * 60L

        /** How long the taps have to settle before the position goes to Audible, in seconds. */
        const val SEEK_SAVE_DELAY = 2.0

        /** How often the volume steps down during the fade. */
        private const val FADE_STEP_MS = 100L

        /** How hard the phone is moved, in g, to count as a shake. */
        private const val SHAKE_FORCE = 2.7f

            private fun isConnectivityLoss(error: Throwable): Boolean {
            var current: Throwable? = error
            while (current != null) {
                if (current is IOException && current !is androidx.media3.exoplayer.drm.MediaDrmCallbackException) return true
                if (current is PlaybackException && current.errorCode in setOf(
                        PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
                        PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
                    )
                ) {
                    return true
                }
                current = current.cause
            }
            return false
        }
    }
}

/**
 * Answers Media3's Widevine key requests: the request goes to Audible through the server, and
 * its licence is handed back to Android's DRM. The device's own provisioning, when it needs one,
 * goes to Google as it always does.
 */
private class WidevineKeys(private val client: ListeningClient, private val asin: () -> String?) : MediaDrmCallback {
    private val provisioning = HttpMediaDrmCallback(null, DefaultHttpDataSource.Factory())

    override fun executeProvisionRequest(uuid: UUID, request: ExoMediaDrm.ProvisionRequest): MediaDrmCallback.Response =
        provisioning.executeProvisionRequest(uuid, request)

    override fun executeKeyRequest(uuid: UUID, request: ExoMediaDrm.KeyRequest): MediaDrmCallback.Response {
        val asin = asin() ?: throw ListeningError.UnreadableKey()
        // Media3 asks on a thread of its own, and waits for the answer there.
        return MediaDrmCallback.Response(runBlocking { client.contentKey(asin, request.data) })
    }
}

/** The app's one player, created at its first use and kept as long as the process lives. */
object AudiblePlayers {
    @Volatile private var player: AudiblePlayer? = null

    internal fun isAppPlayer(candidate: AudiblePlayer) = candidate === player

    fun forgetAccount(context: Context) {
        player?.forgetTitle()
        LastListenedTitle(KeyValueStore.Preferences(context)).value = null
    }

    fun app(context: Context): AudiblePlayer = player ?: synchronized(this) {
        player ?: AudiblePlayer(context.applicationContext, restoresLastTitle = true).also { player = it }
    }
}

/** Set once for the whole app by `ContentView`; null in previews, where nothing plays. */
/**
 * How the player answers a play that stays silent: the first silence rebuilds the stream, the second
 * in a row gives up and says so. Only sound coming out, or the reader asking again, counts from
 * zero: a play the player makes by itself after a rebuild is the same request, still unanswered.
 */
class SilentPlays {
    enum class Answer { REBUILD, GIVE_UP }

    var count = 0
        private set

    fun silence(): Answer {
        count += 1
        return if (count < 2) Answer.REBUILD else Answer.GIVE_UP
    }

    fun soundCame() {
        count = 0
    }

    fun readerAskedToPlay() {
        count = 0
    }
}

/** A play that stayed silent, reported to Sentry with the player's state. */
class SilentPlay(state: String) : IllegalStateException("AudiblePlayer silent play: $state")

val LocalAudiblePlayer = staticCompositionLocalOf<AudiblePlayer?> { null }

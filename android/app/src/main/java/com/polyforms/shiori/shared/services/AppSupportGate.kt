package com.polyforms.shiori.shared.services

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.BuildConfig
import com.polyforms.shiori.shared.ApiEndpoint
import com.polyforms.shiori.shared.ClientIdentity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.HttpURLConnection
import java.net.URL
import java.time.Duration
import java.time.Instant

/** Whether this build still works with the deployed server: the floor `app-config` gives. */
class AppSupportGate {
    sealed interface State {
        data object Supported : State
        data class UpdateRequired(val storeURL: String) : State
    }

    var state by mutableStateOf<State>(State.Supported)
        private set

    @Serializable
    private data class AppConfig(val minimumSupportedAndroidBuild: Int = 1, val playStoreUrl: String = "")

    private var lastCheckedAt: Instant? = null

    /** Debug builds skip the gate; a failed check keeps the app usable, and is tried again next time. */
    suspend fun check(now: Instant = Instant.now()) {
        if (BuildConfig.DEBUG || !isDue(lastCheckedAt, now)) return
        val config = withContext(Dispatchers.IO) {
            runCatching {
                val connection = URL(ApiEndpoint.baseURL.trimEnd('/') + "/app-config").openConnection() as HttpURLConnection
                connection.useCaches = false
                connection.setRequestProperty("User-Agent", ClientIdentity.userAgent)
                connection.inputStream.bufferedReader().use { it.readText() }
            }.getOrNull()
        } ?: return
        val parsed = runCatching { Json { ignoreUnknownKeys = true }.decodeFromString(AppConfig.serializer(), config) }.getOrNull() ?: return
        lastCheckedAt = now
        state = if (BuildConfig.VERSION_CODE < parsed.minimumSupportedAndroidBuild) State.UpdateRequired(parsed.playStoreUrl) else State.Supported
    }

    companion object {
        val checkInterval: Duration = Duration.ofHours(1)

        /** Whether the floor is due to be read again: a brief app switch asks the network nothing. */
        fun isDue(lastCheckedAt: Instant?, now: Instant): Boolean =
            lastCheckedAt == null || Duration.between(lastCheckedAt, now) >= checkInterval
    }
}

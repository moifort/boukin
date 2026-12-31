package com.polyforms.shiori.features.settings

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError

/** What the switch asks of the server: `live` goes through `SettingsApi`, a test builds its own. */
interface AudibleOnlyClient {
    /** Whether a recording is said out only once Audible sells it. */
    suspend fun audibleOnly(): Boolean

    suspend fun setAudibleOnly(enabled: Boolean)

    companion object {
        val live: AudibleOnlyClient = object : AudibleOnlyClient {
            override suspend fun audibleOnly() = SettingsApi.audibleOnly()
            override suspend fun setAudibleOnly(enabled: Boolean) = SettingsApi.setAudibleOnly(enabled)
        }
    }
}

/**
 * "Audible uniquement": whether a recording is said out only once Audible sells it. Kept on the
 * account, so it holds on every phone.
 */
class AudibleOnlyViewModel(private val client: AudibleOnlyClient = AudibleOnlyClient.live) {
    /** Where the switch stands: off until the server answered. */
    var isOn by mutableStateOf(false)
        private set

    /** Counts the choices the server turned down, each of which shakes the row. */
    var refusals by mutableIntStateOf(0)
        private set

    /** What the server holds. Null until it said so. */
    private var kept: Boolean? = null
    private var isSending = false

    suspend fun load() {
        try {
            val answered = client.audibleOnly()
            // Read before a choice the server has since taken: out of date.
            if (kept != null) return
            // Kept under a choice still on its way, for it to fall back on.
            kept = answered
            if (!isSending) isOn = answered
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            reportError(error)
        }
    }

    /**
     * Moves the switch at once, and puts it back if the server refuses. A switch flicked while a
     * choice is on its way sends the last one alone.
     */
    suspend fun set(enabled: Boolean) {
        isOn = enabled
        if (isSending) return
        isSending = true
        try {
            while (isOn != kept) {
                val asked = isOn
                client.setAudibleOnly(asked)
                kept = asked
            }
        } catch (error: Exception) {
            if (isCancellation(error)) throw error
            isOn = kept ?: false
            refusals += 1
            reportError(error)
        } finally {
            isSending = false
        }
    }
}

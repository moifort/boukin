package com.polyforms.shiori.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File
import java.time.Instant
import kotlin.random.Random

/** Keep the dashboard and the last player event independent, in one atomic snapshot. */
@Serializable
internal data class WidgetSnapshot(val owner: String, val shelf: WidgetShelf, val player: WidgetAudio? = null) {
    val visible get() = shelf.merging(player)
}

internal object WidgetFiles {
    private val context get() = AppContext.get()
    private val folder get() = File(context.filesDir, "widgets")
    private val file get() = File(folder, "shelf.json")
    private val preferences get() = context.getSharedPreferences("widgets", Context.MODE_PRIVATE)
    private val covers get() = File(folder, "covers")
    private val json = Json { ignoreUnknownKeys = true }
    private val mutex = Mutex()

    val reader: String?
        get() = if (FirebaseApp.getApps(context).isEmpty()) null else FirebaseAuth.getInstance().currentUser?.uid

    private fun read(): WidgetSnapshot? {
        if (!file.isFile) return null
        return try {
            json.decodeFromString<WidgetSnapshot>(file.readText())
        } catch (error: Exception) {
            reportError(error)
            null
        }
    }

    suspend fun snapshot(): WidgetSnapshot? = locked { read()?.takeIf { it.owner == reader } }

    private suspend fun <T> locked(block: () -> T): T = withContext(Dispatchers.IO) { mutex.withLock { block() } }

    suspend fun clearPreviousAccount() = locked {
        val stale = folder.exists() && (reader == null || read()?.owner != reader)
        if (stale) clear()
        stale
    }

    private fun clear() {
        preferences.edit().remove("pileOffset").apply()
        if (!folder.deleteRecursively()) reportError(IllegalStateException("Could not remove widget files"))
    }

    /** Serialize the read-modify-write with sign-out and player writes, never with network work. */
    suspend fun save(
        owner: String,
        pictures: Map<String, ByteArray>,
        transform: (WidgetSnapshot?) -> WidgetSnapshot?,
    ) = locked {
        if (owner != reader) return@locked
        val previous = read()
        if (previous?.owner != owner && folder.exists()) clear()
        val snapshot = transform(previous?.takeIf { it.owner == owner }) ?: return@locked
        covers.mkdirs()
        pictures.forEach { (id, jpeg) ->
            val target = cover(id)
            if (!target.isFile || !target.readBytes().contentEquals(jpeg)) target.replace(jpeg)
        }
        file.replace(json.encodeToString(snapshot).toByteArray())
        val keep = with(snapshot.shelf) {
            (reading + pile + releases + discoveries + finished + listOfNotNull(audio?.book, snapshot.player?.book))
                .mapTo(mutableSetOf()) { cover(it.id).name }
        }
        covers.listFiles()?.filter { it.name !in keep }?.forEach { it.delete() }
    }

    private fun File.replace(bytes: ByteArray) {
        val temp = File(parentFile, "$name.tmp")
        try {
            temp.writeBytes(bytes)
            check(temp.renameTo(this)) { "Could not replace widget file" }
        } finally {
            temp.delete()
        }
    }

    // Some releases have a title in the id. Keep those names short and path-safe.
    private fun cover(id: String): File {
        val name = Uri.encode(id).takeIf { it.length < 200 } ?: java.util.UUID.nameUUIDFromBytes(id.toByteArray()).toString()
        return File(covers, "$name.jpg")
    }

    suspend fun hasCover(owner: String, id: String): Boolean = locked {
        owner == reader && read()?.owner == owner && cover(id).isFile
    }

    suspend fun shuffle(): Boolean = locked {
        val count = read()?.takeIf { it.owner == reader }?.shelf?.pile?.size ?: 0
        if (count < 2) return@locked false
        val next = (preferences.getInt("pileOffset", 0) + Random.nextInt(1, count)) % count
        preferences.edit().putInt("pileOffset", next).apply()
        true
    }

    suspend fun entry(kind: ShelfKind): ShelfEntry = locked {
        val now = Instant.now()
        val shelf = read()?.takeIf { it.owner == reader }?.visible?.current(now, preferences.getInt("pileOffset", 0))
        val books = if (shelf == null) emptyList() else with(shelf) {
            when (kind) {
                ShelfKind.READING -> reading + listOfNotNull(audio?.book)
                ShelfKind.PILE -> pile.take(4)
                ShelfKind.RELEASES -> releases.take(3)
                ShelfKind.STATISTICS -> finished.take(18)
                ShelfKind.OVERVIEW -> reading + listOfNotNull(audio?.book) + pile.take(4) + discoveries
            }
        }
        val images = mutableMapOf<String, Bitmap>()
        for (book in books) {
            val path = cover(book.id)
            if (path.isFile) BitmapFactory.decodeFile(path.path)?.let { images[book.id] = it }
        }
        ShelfEntry(kind, shelf, images, now)
    }
}

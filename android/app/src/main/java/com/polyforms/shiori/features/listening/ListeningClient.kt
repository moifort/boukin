package com.polyforms.shiori.features.listening

/** What the player asks of the server. */
interface ListeningClient {
    /** A licence to play one title. */
    suspend fun start(asin: String): Playback

    /** The licence answering a Widevine key request. */
    suspend fun contentKey(asin: String, request: ByteArray): ByteArray

    suspend fun savePosition(asin: String, contentReference: String, position: Double)

    /**
     * The audiobooks to play once this one ends, in order: the Audible titles under way, in the
     * order the reader set by hand, then the pile, the last one shelved first, this one aside. The player
     * plays the first; the queue shows them all, so what it lists is what follows.
     */
    suspend fun queue(after: String): List<ListeningQueueEntry>

    /** "En cours" as the reader dragged it, by book; a book of the pile named among them keeps its status. */
    suspend fun order(bookIds: List<String>)

    companion object {
        val live: ListeningClient = object : ListeningClient {
            override suspend fun start(asin: String) = ListeningApi.start(asin, offline = false)
            override suspend fun contentKey(asin: String, request: ByteArray) = ListeningApi.contentKey(asin, request, offline = false)
            override suspend fun savePosition(asin: String, contentReference: String, position: Double) =
                ListeningApi.savePosition(asin, contentReference, position)

            override suspend fun queue(after: String): List<ListeningQueueEntry> {
                val seen = mutableSetOf(after)
                return ListeningApi.queue().mapNotNull(ListeningQueueEntry::of).filter { seen.add(it.id) }
            }

            override suspend fun order(bookIds: List<String>) = ListeningApi.order(bookIds)
        }

        /** Answers a licence with no stream behind it: enough for previews, where nothing plays. */
        val preview: ListeningClient = object : ListeningClient {
            override suspend fun start(asin: String) = Playback.preview
            override suspend fun contentKey(asin: String, request: ByteArray) = ByteArray(0)
            override suspend fun savePosition(asin: String, contentReference: String, position: Double) = Unit
            override suspend fun queue(after: String) = ListeningQueuePreviews
            override suspend fun order(bookIds: List<String>) = Unit
        }
    }
}

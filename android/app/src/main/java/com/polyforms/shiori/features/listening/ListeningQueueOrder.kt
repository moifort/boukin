package com.polyforms.shiori.features.listening

import kotlinx.serialization.json.Json

/**
 * The order the reader gave the player's "À suivre", kept on the phone so it holds across launches
 * and restarts, offline included. The server keeps the order of "En cours" too (`orderListening`);
 * this copy also keeps the pile's part of the list, which the server orders by date, and an order
 * the server has not taken yet, sent again at the next look at the queue.
 */
class ListeningQueueOrder(private val store: KeyValueStore) {
    /** The titles as the reader last ordered them, by ASIN. */
    val saved: List<String> get() = read(SAVED_KEY) ?: emptyList()

    /** "En cours" as dragged, by book, while the server has not taken it. */
    val pending: List<String>? get() = read(PENDING_KEY)

    /** The queue as the reader dragged it. */
    fun save(entries: List<ListeningQueueEntry>) = write(SAVED_KEY, entries.map { it.id })

    /** A title played next: first, before every other. */
    fun putFirst(asin: String) = write(SAVED_KEY, listOf(asin) + saved.filter { it != asin })

    fun setPending(bookIds: List<String>?) = write(PENDING_KEY, bookIds)

    /**
     * The queue the server answered, in the reader's order: the titles they ordered where they put
     * them; a title under way they never ordered — taken up since — first, as the server puts it;
     * one of the pile they never ordered last.
     */
    fun applied(entries: List<ListeningQueueEntry>): List<ListeningQueueEntry> = ordered(entries, saved)

    private fun read(key: String): List<String>? =
        store.get(key)?.let { runCatching { Json.decodeFromString<List<String>>(it) }.getOrNull() }

    private fun write(key: String, values: List<String>?) =
        store.set(key, values?.let { Json.encodeToString(it) })

    companion object {
        private const val SAVED_KEY = "listening.queue.order" // not a symbol
        private const val PENDING_KEY = "listening.queue.pendingBookIDs"

        fun ordered(entries: List<ListeningQueueEntry>, saved: List<String>): List<ListeningQueueEntry> {
            if (saved.isEmpty()) return entries
            val rank = HashMap<String, Int>()
            saved.forEachIndexed { index, id -> rank.putIfAbsent(id, index) }
            val known = entries.filter { it.id in rank }.sortedBy { rank.getValue(it.id) }
            val new = entries.filter { it.id !in rank }
            return new.filter { it.isUnderWay } + known + new.filter { !it.isUnderWay }
        }

        /**
         * The books to send as "En cours": the titles under way, in the queue's order. A title of the
         * pile keeps its status wherever it is dragged: its place is kept on the phone alone.
         */
        fun readingPart(entries: List<ListeningQueueEntry>): List<ListeningQueueEntry> = entries.filter { it.isUnderWay }
    }
}

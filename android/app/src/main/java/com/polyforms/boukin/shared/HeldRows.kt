package com.polyforms.boukin.shared

/**
 * A list read again, with the rows the reader just acted on put back where they stood: the server
 * no longer offers them, but they leave when their button says so, not under the reader's finger.
 */
fun <T> List<T>.keeping(held: List<T>, asIn: List<T>, id: (T) -> String): List<T> {
    if (held.isEmpty()) return this
    val rows = toMutableList()
    // First to last, whatever the order they were acted on.
    val placed = held
        .map { row -> row to (asIn.indexOfFirst { id(it) == id(row) }.takeIf { it >= 0 } ?: Int.MAX_VALUE) }
        .sortedBy { it.second }
    for ((row, index) in placed) {
        if (rows.none { id(it) == id(row) }) rows.add(minOf(index, rows.size), row)
    }
    return rows
}

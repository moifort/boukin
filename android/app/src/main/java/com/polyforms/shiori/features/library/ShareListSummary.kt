package com.polyforms.shiori.features.library

import com.polyforms.shiori.shared.L
import kotlinx.serialization.Serializable

/** A book of a list to share, as its thumbnail draws it. */
@Serializable
data class SharedBook(val coverURL: String? = null)

/**
 * A list the reader may send a friend, as the server sums it up: how many books it holds and the nine
 * its thumbnail draws at most, those with a cover first. Never empty, and never a book marked "do not
 * share".
 */
@Serializable
data class ShareListSummary(val list: ShareList, val count: Int, val books: List<SharedBook>) {
    val id: ShareList get() = list
    val coverURLs: List<String> get() = books.mapNotNull { it.coverURL }
}

/** The list as the sheet names it. */
val ShareList.title: String
    get() = when (this) {
        ShareList.WISHLIST -> L("Idées cadeaux")
        ShareList.LOVED -> L("Coups de cœur")
        ShareList.READ_LAST_YEAR -> L("Lus ces 12 derniers mois")
    }

/** The list as its thumbnail names it, on a cover's width. */
val ShareList.caption: String
    get() = if (this == ShareList.READ_LAST_YEAR) L("En 12 mois") else title

val ShareList.symbol: String
    get() = when (this) {
        ShareList.WISHLIST -> "gift.fill"
        ShareList.LOVED -> "heart.fill"
        ShareList.READ_LAST_YEAR -> "checkmark.circle.fill"
    }

/** What the sheet says when the list holds nothing to send. */
val ShareList.emptyTitle: String
    get() = when (this) {
        ShareList.WISHLIST -> L("Aucune idée cadeau")
        ShareList.LOVED -> L("Aucun coup de cœur")
        ShareList.READ_LAST_YEAR -> L("Aucun livre lu depuis un an")
    }

/** The identifier the end-to-end flows tap. */
val ShareList.tag: String
    get() = when (this) {
        ShareList.WISHLIST -> "wishlist"
        ShareList.LOVED -> "loved"
        ShareList.READ_LAST_YEAR -> "readLastYear"
    }

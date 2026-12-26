package com.polyforms.shiori.features.influencers

import androidx.annotation.DrawableRes
import com.polyforms.shiori.R
import com.polyforms.shiori.features.authors.ShelvedPerson
import com.polyforms.shiori.features.book.Change
import com.polyforms.shiori.features.wishlist.Wishlist
import com.polyforms.shiori.features.wishlist.cover
import com.polyforms.shiori.features.wishlist.entries
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.ReadingStatus
import java.text.Normalizer
import kotlinx.serialization.Serializable

/** A network a recommender was met on, as the scan of a screenshot read it. */
enum class SocialPlatform(
    /** The network's own name, never translated: "TikTok". Null for one the scan could not name. */
    val label: String?,
    /** The network's own mark, drawn as a template. Null for one the scan could not name. */
    @DrawableRes val logo: Int?,
) {
    TIKTOK("TikTok", R.drawable.logo_tiktok),
    INSTAGRAM("Instagram", R.drawable.logo_instagram),
    YOUTUBE("YouTube", R.drawable.logo_youtube),
    X("X", R.drawable.logo_x),
    THREADS("Threads", R.drawable.logo_threads),
    BLUESKY("Bluesky", R.drawable.logo_bluesky),
    FACEBOOK("Facebook", R.drawable.logo_facebook),
    OTHER(null, null),
}

/** The account's address on one network. */
data class InfluencerLink(val platform: SocialPlatform, val url: String)

/** The account's handle on one network, what its link is built from. */
data class InfluencerAccount(val platform: SocialPlatform, val handle: String)

/**
 * A reader's correction of an account, for every reader: a field null is left alone. `accounts`
 * replaces the whole list; the picture is one the portrait picker offered or an address pasted.
 */
data class InfluencerCorrection(
    val biography: Change<String>? = null,
    val accounts: List<InfluencerAccount>? = null,
    val avatarURL: String? = null,
) {
    val isEmpty: Boolean get() = this == InfluencerCorrection()
}

/** The handle past its "@", and past a space a screenshot was read with. */
private fun bareHandle(handle: String): String = handle.dropWhile { it == '@' || it.isWhitespace() }

/** The letter on an account's disc: the handle's first, past its "@". */
private fun initialOf(handle: String): String {
    val bare = bareHandle(handle)
    return if (bare.isEmpty()) "?" else bare.substring(0, bare.offsetByCodePoints(0, 1)).uppercase()
}

/** Everything an influencer's page draws: who they are on which networks, and the reader's books they recommended. */
data class InfluencerPage(
    /** As last shown on a screenshot: "@lecturesdelea". */
    val handle: String,
    /** First met first. Empty for someone typed by hand on a book. */
    val platforms: List<SocialPlatform>,
    val links: List<InfluencerLink> = emptyList(),
    /** The handle on each network its links are built from: what the edit form opens on. */
    val accounts: List<InfluencerAccount> = emptyList(),
    val favorite: Boolean = false,
    /** The reader scanned one of their posts, so the "…" menu corrects them. Someone typed by hand on a book is corrected there. */
    val isCorrectable: Boolean = false,
    /** Two sentences on who they are and what they read, once the web was asked. */
    val biography: String? = null,
    /** Their profile picture, copied by the server. Null when none was found. */
    val avatarURL: String? = null,
    /** Nobody looked them up yet: the page asks again, waiting, while the pill says the AI is at work. */
    val isAwaitingCatalogue: Boolean = false,
    val recommendedCount: Int = 0,
    val readCount: Int = 0,
    val toReadCount: Int = 0,
    /** The mean of the reader's stars on what they recommended. Null until one is rated. */
    val averageRating: Double? = null,
    /** On the pile or open, the latest added first. */
    val toRead: List<Book> = emptyList(),
    /** Finished, the latest finished first. */
    val read: List<Book> = emptyList(),
    /** Given up on, the latest dropped first. */
    val dropped: List<Book> = emptyList(),
    /** Those the reader does not hold yet: wished for or awaited, from a screenshot the account posted. */
    val wishlist: Wishlist = Wishlist(),
) {
    val initial: String get() = initialOf(handle)

    /** "TikTok · Instagram": where they were met. */
    val networks: String? get() = platforms.mapNotNull { it.label }.joinToString(" · ").ifEmpty { null }

    /** The cover the hero's ground is blurred from: the first the page draws. */
    val backdropURL: String? get() = (toRead + wishlist.entries.map { it.cover } + read + dropped).firstNotNullOfOrNull { it.coverURL }
}

/**
 * An account in the Library's list, listed as an author or a narrator is: its picture, and the
 * reader's books it recommended, still to read first.
 */
@Serializable
data class FollowedInfluencer(
    val handle: String,
    val platforms: List<SocialPlatform>,
    val avatarURL: String?,
    val recommendedCount: Int,
    override val books: List<Book>,
    /** Those of the wishlist it recommended. */
    val wishlist: Wishlist = Wishlist(),
    /** The reader hearted the account: a heart follows its name. */
    override val favorite: Boolean = false,
) : ShelvedPerson {
    override val id: String get() = handle
    override val key: String get() = handle
    override val name: String get() = handle
    override val portraitURL: String? get() = avatarURL
    override val initials: String get() = initialOf(handle)

    /**
     * The letter the A to Z list files the account under: its handle's first, past the "@" and
     * without its accent or any other mark set on it, or "#" when it is no Latin letter. The server
     * orders the accounts on the same handle.
     */
    override val indexLetter: String
        get() = Normalizer.normalize(bareHandle(handle), Normalizer.Form.NFD).uppercase().firstOrNull()?.takeIf { it in 'A'..'Z' }?.toString() ?: "#"

    /** A handle has no surname to set in bold. */
    override val surname: String? get() = null

    /** The books still to read, drawn before the wishlist's. */
    val ahead: List<Book> get() = books.filter { it.isAhead }

    /** The books read or dropped, drawn after them. */
    val behind: List<Book> get() = books.filterNot { it.isAhead }

    private val Book.isAhead: Boolean get() = status == ReadingStatus.TO_READ || status == ReadingStatus.READING
}

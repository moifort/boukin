package com.polyforms.boukin.features.influencers

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.friends.Friend
import com.polyforms.boukin.features.friends.FriendScreen
import com.polyforms.boukin.features.friends.friendsSnapshot
import com.polyforms.boukin.features.people.KnownPerson
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.wishlist.WishlistSource
import com.polyforms.boukin.features.wishlist.source
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.platform.Navigator
import com.polyforms.boukin.shared.platform.currentNavigator

/**
 * Whoever recommended a book, as the page their name opens: the account that posted the screenshot
 * it was scanned from, or a name typed by hand, on an influencer's page; a friend on their own.
 */
sealed interface Recommender {
    data class Account(val name: String) : Recommender
    data class OfFriend(val friendId: String, val name: String, val avatar: AccountAvatar) : Recommender

    /** The account to ask a picture of; null for a friend. */
    val accountName: String? get() = (this as? Account)?.name

    /** The same, a friend's page where the name turns out to be one of theirs. */
    fun resolved(friends: List<Friend>): Recommender = accountName?.let { named(it, friends) } ?: this

    companion object {
        /**
         * Whoever a name alone stands for, as a book of the library and a scan's review keep it: the
         * one friend who goes by it, as their avatar is lent to it; an account's page for anybody else.
         */
        fun named(name: String, friends: List<Friend>): Recommender {
            val key = KnownPerson.key(name)
            val friend = friends.filter { KnownPerson.key(it.firstName.orEmpty()) == key }.singleOrNull()
            if (key.isEmpty() || friend == null) return Account(name)
            return OfFriend(friend.userId, friend.displayName, friend.avatar)
        }

        /** The friends the Amis tab showed last, there before the server answers. */
        val friendsKept: List<Friend> get() = friendsSnapshot.read().orEmpty()
    }
}

/** Who recommended it, with a page to open. Null when nobody did, or for a friend the wish no longer knows. */
val Wish.recommender: Recommender?
    get() {
        val name = recommendedBy ?: return null
        // A name the reader wrote is not the friend the wish came from.
        if (origin != Wish.Origin.FRIEND || recommendation?.recommenderName != null) return Recommender.Account(name)
        return friendId?.let { Recommender.OfFriend(it, name, AccountAvatar.Initials) }
    }

/** Who recommended it, with a page to open: whom the reader named, else the friend whose shelf it was awaited from, else whom the scan's review named. */
val AwaitedEdition.recommender: Recommender?
    get() {
        val name = recommendedBy ?: return null
        if (source != WishlistSource.FRIEND || recommendation?.recommenderName != null) return Recommender.Account(name)
        return Recommender.OfFriend(ownerId, name, AccountAvatar.Initials)
    }

/**
 * The picture of the account behind a recommendation, for its bubble. Free: only the account's own
 * page asks the web for one, so it is read again when that page closes. A failure leaves the initial.
 */
class RecommenderPortrait(private val client: InfluencersClient = InfluencersClient.live) {
    var url by mutableStateOf<String?>(null)
        private set
    private var name: String? = null

    /** Another name drops the picture at once: never one account's face under another's name. */
    suspend fun load(name: String?) {
        if (name != this.name) url = null
        this.name = name
        if (name == null) return
        val found = try {
            client.portrait(name)
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            return
        }
        if (name == this.name) url = found
    }
}

/** Pushes the page of whoever recommended the book, and reads their picture again once it closes. */
@Composable
fun rememberRecommenderOpener(portrait: RecommenderPortrait, navigator: Navigator = currentNavigator): (Recommender) -> Unit {
    // The account whose page is open, and how deep this screen stands under it.
    var opened by remember(portrait) { mutableStateOf<Pair<String, Int>?>(null) }
    LaunchedEffect(opened, navigator.depth) {
        val (name, depth) = opened ?: return@LaunchedEffect
        if (navigator.depth > depth) return@LaunchedEffect
        portrait.load(name)
        opened = null
    }
    return { recommender ->
        opened = recommender.accountName?.let { it to navigator.depth }
        when (recommender) {
            is Recommender.Account -> navigator.push { InfluencerScreen(recommender.name) }
            is Recommender.OfFriend -> navigator.push { FriendScreen(recommender.friendId, recommender.name, recommender.avatar) }
        }
    }
}

package com.polyforms.shiori.features.people

import com.polyforms.shiori.shared.CoverImages
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** The people the signed-in reader may name; null in a preview, which then offers nobody. */
val LocalKnownPeople = staticCompositionLocalOf<KnownPeople?> { null }

/**
 * The people the reader may name on a book, one tap away under the name's field.
 *
 * The list opens on what the phone kept, and the server is asked behind it each time a sheet shows
 * it: nothing is requested at launch. A portrait picked once with a contact follows that name to
 * the next book, on this phone only. `scope` outlives the sheets.
 */
class KnownPeople(private val scope: CoroutineScope, private val client: KnownPeopleClient = KnownPeopleClient.live) {
    var people by mutableStateOf<List<KnownPerson>>(emptyList())
        private set

    private var accountID: String? = null

    /** The portraits of contacts named on a book not saved yet, until the server names them. */
    private val heldPortraits = mutableMapOf<String, ContactPortrait>()
    private var refreshing: Job? = null
    private var writing: Job? = null

    /** When the server last answered since the account opened, in milliseconds. */
    private var answeredAt: Long? = null

    /** The pictures the accounts' pages showed, and when. */
    private val shownPictures = mutableMapOf<String, ShownPicture>()

    private class ShownPicture(val url: String?, val at: Long)

    /**
     * The names a page looks for, and those among them the server answered without: a former
     * friend's on a wish. They are not asked for again this session.
     */
    private val sought = mutableSetOf<String>()
    private val strangers = mutableSetOf<String>()

    /** Follows the session: an account opens on what this phone kept for it, and the end of one leaves nobody behind. */
    fun open(accountID: String?) {
        if (this.accountID == accountID) return
        refreshing?.cancel()
        refreshing = null
        this.accountID = accountID
        heldPortraits.clear()
        answeredAt = null
        shownPictures.clear()
        sought.clear()
        strangers.clear()
        people = accountID?.let(client::read).orEmpty()
    }

    /** Asks the server, once at a time. The request outlives the sheet that wanted it, and a failure keeps the people already there. */
    fun refresh(): Job? {
        refreshing?.takeIf { it.isActive }?.let { return it }
        val account = accountID ?: return null
        val start = System.currentTimeMillis()
        return scope.launch {
            try {
                val fetched = client.fetch()
                if (accountID == account) adopt(fetched, start)
            } catch (error: Throwable) {
                if (isCancellation(error)) throw error
                if (accountID == account) reportError(error)
            }
        }.also { refreshing = it }
    }

    /**
     * The face a name wears beside its words, the one its shortcut draws: a friend's avatar, a
     * contact's portrait, else their initials. Null for an account, whose picture is its page's,
     * and for somebody not known here.
     */
    fun avatar(name: String?): AccountAvatar? {
        val key = name?.let(KnownPerson::key)?.ifEmpty { null } ?: return null
        return people.firstOrNull { it.id == key && !it.isAccount }?.avatar
    }

    /**
     * The face on a cover's pill, which has only this list to draw it from: an account wears its
     * picture there, where a book's « Commentaires » reads the one its page last found.
     */
    fun pillFace(name: String?): AccountAvatar? {
        val key = name?.let(KnownPerson::key)
        val account = people.firstOrNull { it.id == key && it.isAccount } ?: return avatar(name)
        return account.pictureURL?.let(AccountAvatar::Photo)
    }

    /**
     * The picture an account's page just showed, found by its first lookup or picked by the reader:
     * its pills wear it at once, without asking the server again.
     */
    fun keepPicture(url: String?, name: String) {
        val key = KnownPerson.key(name)
        shownPictures[key] = ShownPicture(url, System.currentTimeMillis())
        val account = people.firstOrNull { it.id == key && it.isAccount } ?: return
        if (account.pictureURL == url) return
        people = people.map { if (it === account) it.copy(pictureURL = url) else it }
        // The same picture under a new signature is not worth a write.
        if (account.pictureURL?.let(CoverImages::key) != url?.let(CoverImages::key)) keep()
    }

    /** Whether one of these names wears a picture whose link may have expired. */
    private fun holdsOldLink(keys: Set<String>, now: Long): Boolean {
        val answered = answeredAt ?: return false
        return now - answered > LINK_LIFETIME && people.any { it.pictureURL != null && it.id in keys }
    }

    /**
     * For a page that draws the faces of these names: asks the server once a session, again for
     * somebody it was not asked about yet, and for an account's picture once its link is old.
     */
    fun recognize(names: List<String?>, now: Long = System.currentTimeMillis()): Job? {
        val keys = names.mapNotNull { it?.let(KnownPerson::key)?.ifEmpty { null } }.toSet()
        val unknown = keys - people.map { it.id }.toSet()
        if (keys.isEmpty() || (answeredAt != null && strangers.containsAll(unknown) && !holdsOldLink(keys, now))) return null
        sought += unknown
        return refresh()
    }

    /** Puts the person just named first, without waiting for the server. */
    fun remember(name: String, portrait: ContactPortrait?, role: PersonRole) {
        val key = KnownPerson.key(name)
        if (key.isEmpty()) return
        val before = people.firstOrNull { it.id == key }
        val chosen = (before ?: KnownPerson(name, isAccount = name.startsWith("@"))).chosen(role, System.currentTimeMillis())
        val person = if (portrait != null) chosen.copy(portrait = portrait) else chosen
        people = if (before == null) people + person else people.map { if (it.id == key) person else it }
        keep()
    }

    /** Keeps the portrait of a contact named on a book still to be saved. The name itself is offered only once the book is there. */
    fun hold(portrait: ContactPortrait, name: String) {
        heldPortraits[KnownPerson.key(name)] = portrait
    }

    /**
     * The server's people, with what only this phone knows of them. What was named since the
     * request left is not in its answer yet, and stays.
     */
    private fun adopt(fetched: List<KnownPerson>, start: Long) {
        answeredAt = System.currentTimeMillis()
        val known = people.associateBy { it.id }
        val answered = fetched.map { it.id }.toSet()
        strangers += sought - answered
        sought.clear()
        fun isNew(person: KnownPerson) = (person.lastChosen ?: Long.MIN_VALUE) >= start
        people = fetched.map { person ->
            val kept = known[person.id]
            val isRecent = kept != null && isNew(kept)
            val shown = shownPictures[person.id]?.takeIf { person.isAccount && it.at >= start }
            person.copy(
                pictureURL = if (shown != null) shown.url else person.pictureURL,
                lastChosen = kept?.lastChosen,
                portrait = heldPortraits.remove(person.id) ?: kept?.portrait,
                recommended = if (isRecent) maxOf(person.recommended, kept!!.recommended) else person.recommended,
                gave = if (isRecent) maxOf(person.gave, kept!!.gave) else person.gave,
            )
        } + people.filter { it.id !in answered && isNew(it) }
        keep()
    }

    /** One write at a time, so the last list kept is the last one shown. */
    private fun keep() {
        val account = accountID ?: return
        val kept = people
        val previous = writing
        writing = scope.launch {
            previous?.join()
            client.write(kept, account)
        }
    }

    private companion object {
        /** How long a picture's link is sure to open it: the server never hands out one with less left. */
        const val LINK_LIFETIME = 15 * 60 * 1000L
    }
}

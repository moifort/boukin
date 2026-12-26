package com.polyforms.shiori.features.people

import com.polyforms.shiori.features.friends.avatarOf
import com.polyforms.shiori.shared.account.AccountAvatar
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import java.text.Collator
import java.text.Normalizer
import java.util.Base64

/** What a person did for a book. Each sheet that asks for a name asks for one of these. */
enum class PersonRole { RECOMMENDER, GIVER }

/** A contact's portrait, small: equal by what it holds, kept on disk as text. */
@Serializable(with = ContactPortrait.Serializer::class)
class ContactPortrait(val data: ByteArray) {
    override fun equals(other: Any?): Boolean = other is ContactPortrait && data.contentEquals(other.data)
    override fun hashCode(): Int = data.contentHashCode()

    object Serializer : KSerializer<ContactPortrait> {
        override val descriptor = PrimitiveSerialDescriptor("ContactPortrait", PrimitiveKind.STRING)
        override fun serialize(encoder: Encoder, value: ContactPortrait) = encoder.encodeString(Base64.getEncoder().encodeToString(value.data))
        override fun deserialize(decoder: Decoder) = ContactPortrait(Base64.getDecoder().decode(decoder.decodeString()))
    }
}

/**
 * Someone the reader may name on a book, offered as a shortcut under the name's field: whoever
 * already recommended or gave them one, and their friends.
 */
@Serializable
data class KnownPerson(
    val name: String,
    val recommended: Int = 0,
    val gave: Int = 0,
    /** An account met on a social network, rather than somebody the reader knows. */
    val isAccount: Boolean = false,
    /** The hero or colour of the friend who goes by this name, as the server names them. */
    val avatarHero: String? = null,
    val avatarColor: String? = null,
    /** An account's picture. */
    val pictureURL: String? = null,
    /** The portrait of the contact picked under this name. Never leaves this phone. */
    val portrait: ContactPortrait? = null,
    /** When this phone last named them, in milliseconds: the server only knows how many books do. */
    val lastChosen: Long? = null,
) {
    /** Two spellings of a name are one person, as on the server. */
    val id: String get() = key(name)

    /**
     * What a friend wears first: it is theirs, where a contact of the same first name may be
     * somebody else. Then the contact's portrait, the initials.
     */
    val avatar: AccountAvatar
        get() = avatarOf(avatarHero, avatarColor).takeIf { it != AccountAvatar.Initials }
            ?: portrait?.let { AccountAvatar.PickedPhoto(it.data) }
            ?: AccountAvatar.Initials

    fun books(role: PersonRole): Int = when (role) {
        PersonRole.RECOMMENDER -> recommended
        PersonRole.GIVER -> gave
    }

    fun chosen(role: PersonRole, at: Long): KnownPerson = when (role) {
        PersonRole.RECOMMENDER -> copy(lastChosen = at, recommended = maxOf(recommended, 1))
        PersonRole.GIVER -> copy(lastChosen = at, gave = maxOf(gave, 1))
    }

    /** Every word typed starts a word of the name, whatever the accents and the case: "cle" finds "Jean-Clément Roy". */
    fun matches(typed: String): Boolean {
        val words = wordsOf(name)
        return wordsOf(typed).all { start -> words.any { it.startsWith(start) } }
    }

    companion object {
        private val marks = Regex("\\p{M}+")
        private val spaces = Regex("\\s+")
        private val notWords = Regex("[^\\p{L}\\p{N}]+")

        /** Accents and case set aside, spaces single. */
        fun key(name: String): String =
            Normalizer.normalize(name.lowercase(), Normalizer.Form.NFD).replace(marks, "").trim().replace(spaces, " ")

        private fun wordsOf(text: String): List<String> = key(text).split(notWords).filter { it.isNotEmpty() }

        /**
         * Whoever already played this part, then the other, then the friends no book names. Within
         * each, the last chosen first, then the most named.
         */
        fun order(role: PersonRole): Comparator<KnownPerson> {
            val names = Collator.getInstance()
            return compareByDescending<KnownPerson> { it.books(role) > 0 }
                .thenByDescending { it.recommended + it.gave > 0 }
                .thenByDescending { it.lastChosen ?: Long.MIN_VALUE }
                .thenByDescending { it.books(role) }
                .thenByDescending { it.recommended + it.gave }
                .thenComparator { left, right -> names.compare(left.name, right.name) }
        }
    }
}

/**
 * The order a sheet opens on: whoever it already names, then the likeliest. An account gives no
 * book: it is offered as a giver only once it was one.
 */
fun List<KnownPerson>.suggested(role: PersonRole, naming: String): List<KnownPerson> {
    val named = KnownPerson.key(naming)
    val sorted = filter { role != PersonRole.GIVER || !it.isAccount || it.gave > 0 || it.id == named }.sortedWith(KnownPerson.order(role))
    return sorted.filter { it.id == named } + sorted.filter { it.id != named }
}

/** Those a text looks for: everybody for nothing, or for one of them in full. */
fun List<KnownPerson>.narrowed(typed: String): List<KnownPerson> {
    val key = KnownPerson.key(typed)
    return if (key.isEmpty() || any { it.id == key }) this else filter { it.matches(typed) }
}

package com.polyforms.shiori.features.people

import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.account.AvatarColor
import com.polyforms.shiori.shared.account.AvatarHero
import com.polyforms.shiori.shared.snapshotJson
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class KnownPersonTest {
    private val camille = KnownPerson("Camille", recommended = 3, gave = 1, avatarHero = "ALICE")
    private val marc = KnownPerson("Marc Dubois", recommended = 5)
    private val mother = KnownPerson("Maman", gave = 3)
    private val account = KnownPerson("@lecturesdelea", recommended = 4, isAccount = true)
    private val friend = KnownPerson("Hugo", avatarHero = "KVOTHE")
    private val everyone = listOf(friend, mother, camille, account, marc)

    @Test
    fun `whoever played the part comes first and a friend never named last`() {
        assertEquals(
            listOf("Marc Dubois", "@lecturesdelea", "Camille", "Maman", "Hugo"),
            everyone.suggested(PersonRole.RECOMMENDER, "").map { it.name },
        )
    }

    @Test
    fun `an account is no giver until it gave a book`() {
        assertEquals(listOf("Maman", "Camille", "Marc Dubois", "Hugo"), everyone.suggested(PersonRole.GIVER, "").map { it.name })
        val generous = account.copy(gave = 1)
        assertEquals(listOf(generous), listOf(generous).suggested(PersonRole.GIVER, ""))
        assertEquals(listOf(account), listOf(account).suggested(PersonRole.GIVER, "@LecturesDeLea"))
    }

    @Test
    fun `the last chosen leads those who played the part`() {
        val chosen = camille.chosen(PersonRole.RECOMMENDER, 1_000)
        assertEquals(chosen, listOf(marc, chosen).suggested(PersonRole.RECOMMENDER, "").first())
    }

    @Test
    fun `a friend no book names any more comes after those one does`() {
        val former = friend.copy(lastChosen = 1_000)
        assertEquals(listOf(mother, former), listOf(former, mother).suggested(PersonRole.RECOMMENDER, ""))
    }

    @Test
    fun `whoever the field names leads`() {
        assertEquals(friend, everyone.suggested(PersonRole.RECOMMENDER, "  hugo ").first())
    }

    @Test
    fun `typing keeps the names whose words start that way`() {
        val people = listOf(marc, mother, KnownPerson("Jean-Clément Roy"), account)
        fun found(typed: String) = people.narrowed(typed).map { it.name }
        assertEquals(listOf("Marc Dubois", "Maman"), found("ma"))
        assertEquals(listOf("Marc Dubois"), found("dub"))
        assertEquals(listOf("Jean-Clément Roy"), found("CLE"))
        assertEquals(listOf("@lecturesdelea"), found("lect"))
        assertTrue(found("zz").isEmpty())
    }

    @Test
    fun `nothing typed or a whole name keeps everybody`() {
        assertEquals(everyone, everyone.narrowed(" "))
        assertEquals(everyone, everyone.narrowed("cAmille"))
    }

    @Test
    fun `a friend wears their own avatar before a contact's portrait`() {
        val portrait = ContactPortrait(byteArrayOf(1))
        assertEquals(AccountAvatar.Hero(AvatarHero.ALICE), camille.copy(portrait = portrait).avatar)
        val contact = marc.copy(portrait = portrait)
        assertArrayEquals(byteArrayOf(1), (contact.avatar as AccountAvatar.PickedPhoto).data)
        assertEquals(AccountAvatar.Initials, marc.avatar)
        assertEquals(AccountAvatar.Tinted(AvatarColor.PINK), contact.copy(avatarColor = "PINK").avatar)
    }

    @Test
    fun `a portrait is kept on disk with its name`() {
        val contact = marc.copy(portrait = ContactPortrait(byteArrayOf(1, -2, 3)), lastChosen = 5)
        val text = snapshotJson.encodeToString(KnownPerson.serializer(), contact)
        assertEquals(contact, snapshotJson.decodeFromString(KnownPerson.serializer(), text))
    }
}

class KnownPeopleTest {
    private val marc = KnownPerson("Marc Dubois", recommended = 1)

    private class FakePeople(
        private val kept: Map<String, List<KnownPerson>> = emptyMap(),
        var answers: suspend () -> List<KnownPerson>,
    ) : KnownPeopleClient {
        var fetches = 0
        val written = mutableListOf<List<KnownPerson>>()
        override suspend fun fetch(): List<KnownPerson> {
            fetches++
            return answers()
        }
        override fun read(accountID: String) = kept[accountID]
        override suspend fun write(people: List<KnownPerson>, accountID: String) {
            written += people
        }
    }

    @Test
    fun `an account opens on what was kept and leaves nobody behind`() = runBlocking {
        val known = KnownPeople(this, FakePeople(mapOf("me" to listOf(marc))) { listOf(marc) })
        known.open("me")
        assertEquals(listOf(marc), known.people)
        known.open(null)
        assertTrue(known.people.isEmpty())
        known.open("somebody else")
        assertTrue(known.people.isEmpty())
    }

    @Test
    fun `every sheet asks the server once at a time`() = runBlocking {
        val client = FakePeople { listOf(marc) }
        val known = KnownPeople(this, client)
        known.open("me")
        val first = known.refresh()
        known.refresh()
        first?.join()
        assertEquals(1, client.fetches)
        known.refresh()?.join()
        assertEquals(2, client.fetches)
    }

    @Test
    fun `nobody signed in asks nothing`() = runBlocking {
        val client = FakePeople { listOf(marc) }
        assertNull(KnownPeople(this, client).refresh())
        assertEquals(0, client.fetches)
    }

    @Test
    fun `a failure keeps the people and the next sheet asks again`() = runBlocking {
        val client = FakePeople(mapOf("me" to listOf(marc))) { throw IOException("offline") }
        val known = KnownPeople(this, client)
        known.open("me")
        known.refresh()?.join()
        assertEquals(listOf(marc), known.people)
        client.answers = { emptyList() }
        known.refresh()?.join()
        assertTrue(known.people.isEmpty())
    }

    @Test
    fun `a portrait follows the name whatever the spelling the server keeps`() = runBlocking {
        val portrait = ContactPortrait(byteArrayOf(1, 2))
        val known = KnownPeople(this, FakePeople { listOf(KnownPerson("Léa Martin", gave = 2)) })
        known.open("me")
        known.remember("lea martin", portrait, PersonRole.GIVER)
        known.refresh()?.join()
        assertEquals(listOf("Léa Martin"), known.people.map { it.name })
        assertEquals(portrait, known.people.first().portrait)
        assertNotNull(known.people.first().lastChosen)
    }

    @Test
    fun `naming someone again without a portrait keeps theirs`() = runBlocking {
        val portrait = ContactPortrait(byteArrayOf(1))
        val client = FakePeople { emptyList() }
        val known = KnownPeople(this, client)
        known.open("me")
        known.remember("Marc Dubois", portrait, PersonRole.GIVER)
        known.remember("Marc Dubois", null, PersonRole.RECOMMENDER)
        val person = known.people.single()
        assertEquals(portrait, person.portrait)
        assertEquals(1, person.gave)
        assertEquals(1, person.recommended)
    }

    @Test
    fun `someone the server no longer names leaves`() = runBlocking {
        val known = KnownPeople(this, FakePeople { emptyList() })
        known.open("me")
        known.remember("Marc Dubois", null, PersonRole.GIVER)
        Thread.sleep(5)
        known.refresh()?.join()
        assertTrue(known.people.isEmpty())
    }

    @Test
    fun `what was named while the server answers stays`() = runBlocking {
        val server = CompletableDeferred<List<KnownPerson>>()
        val client = FakePeople { server.await() }
        val known = KnownPeople(this, client)
        known.open("me")
        val refresh = known.refresh()
        known.remember("Maman", null, PersonRole.GIVER)
        known.remember("Marc Dubois", null, PersonRole.GIVER)
        server.complete(listOf(marc))
        refresh?.join()
        assertEquals(listOf("Marc Dubois", "Maman"), known.people.map { it.name })
        assertEquals(1, known.people.first().recommended)
        assertEquals(1, known.people.first().gave)
    }

    @Test
    fun `a name on a book wears the face of its shortcut`() = runBlocking {
        val friend = KnownPerson("Jean-Claude", avatarHero = "ALICE")
        val account = KnownPerson("@lecturesdelea", isAccount = true)
        val known = KnownPeople(this, FakePeople(mapOf("me" to listOf(friend, account, marc))) { emptyList() })
        known.open("me")
        assertEquals(AccountAvatar.Hero(AvatarHero.ALICE), known.avatar("jean-claude"))
        assertEquals(AccountAvatar.Initials, known.avatar("Marc Dubois"))
        // An account wears its picture, and nobody lends a face to a stranger.
        assertNull(known.avatar("@lecturesdelea"))
        assertNull(known.avatar("Sophie"))
        assertNull(known.avatar(null))
    }

    @Test
    fun `a page asks once a session and again for somebody new`() = runBlocking {
        val client = FakePeople(mapOf("me" to listOf(marc))) { listOf(marc) }
        val known = KnownPeople(this, client)
        known.open("me")
        assertNull(known.recognize(listOf(null, " ")))
        known.recognize(listOf("Marc Dubois", null))?.join()
        assertEquals(1, client.fetches)
        assertNull(known.recognize(listOf("marc dubois")))
        known.recognize(listOf("Marc Dubois", "Sophie"))?.join()
        assertEquals(2, client.fetches)
        // The server does not know her: asking again would answer the same.
        assertNull(known.recognize(listOf("Sophie")))
    }

    @Test
    fun `a portrait held for a scan waits for its book`() = runBlocking {
        val client = FakePeople { emptyList() }
        val known = KnownPeople(this, client)
        known.open("me")
        val portrait = ContactPortrait(byteArrayOf(3))
        known.hold(portrait, "marc dubois")
        assertTrue(known.people.isEmpty())
        known.refresh()?.join()
        assertTrue(known.people.isEmpty())
        client.answers = { listOf(marc) }
        known.refresh()?.join()
        assertEquals(portrait, known.people.first().portrait)
    }
}

package com.polyforms.shiori.features.people

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.polyforms.shiori.shared.AppContext
import com.polyforms.shiori.shared.SnapshotCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer

/** What the shortcuts read and write; a test brings its own. */
interface KnownPeopleClient {
    suspend fun fetch(): List<KnownPerson>

    /** What this phone kept for an account, if anything. */
    fun read(accountID: String): List<KnownPerson>?
    suspend fun write(people: List<KnownPerson>, accountID: String)

    companion object {
        val live: KnownPeopleClient = object : KnownPeopleClient {
            override suspend fun fetch() = PeopleApi.people()
            override fun read(accountID: String) = snapshot(accountID).read()

            /** The session's end empties the folder. A write it overtook takes itself back. */
            override suspend fun write(people: List<KnownPerson>, accountID: String) = withContext(Dispatchers.IO) {
                if (accountID != signedIn) return@withContext
                val snapshot = snapshot(accountID)
                snapshot.write(people)
                if (accountID != signedIn) snapshot.forget()
            }
        }

        private val signedIn: String?
            get() = if (FirebaseApp.getApps(AppContext.get()).isEmpty()) null else FirebaseAuth.getInstance().currentUser?.uid

        /** One file per account: the portraits in it are the reader's own contacts. */
        private fun snapshot(accountID: String) = SnapshotCache("known-people-$accountID", 1, ListSerializer(KnownPerson.serializer()))
    }
}

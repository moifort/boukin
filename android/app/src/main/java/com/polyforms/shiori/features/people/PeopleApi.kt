package com.polyforms.shiori.features.people

import com.polyforms.shiori.graphql.PeopleQuery
import com.polyforms.shiori.shared.GraphQLClient
import com.polyforms.shiori.shared.Showcase

object PeopleApi {
    /** Everyone the reader may name on a book. */
    suspend fun people(): List<KnownPerson> {
        if (Showcase.isOn) return PeopleFixtures.people
        return GraphQLClient.fetch(PeopleQuery()).people.map { person ->
            KnownPerson(
                name = person.name,
                recommended = person.recommendedCount,
                gave = person.gaveCount,
                isAccount = person.isAccount,
                avatarHero = person.avatarHero?.rawValue,
                avatarColor = person.avatarColor?.rawValue,
                pictureURL = person.pictureUrl,
            )
        }
    }
}

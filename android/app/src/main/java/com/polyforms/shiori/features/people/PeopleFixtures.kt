package com.polyforms.shiori.features.people

import com.polyforms.shiori.features.influencers.InfluencerFixtures

object PeopleFixtures {
    /** A reader who named a few people and an account, and has two friends they never did. */
    val people: List<KnownPerson> by lazy {
        listOf(
            KnownPerson("@lecturesdelea", recommended = 4, isAccount = true, pictureURL = InfluencerFixtures.page.avatarURL),
            KnownPerson("Camille", recommended = 3, gave = 1, avatarHero = "ALICE"),
            KnownPerson("Marc Dubois", recommended = 2, gave = 1),
            KnownPerson("Maman", gave = 3),
            KnownPerson("Hugo", recommended = 1, avatarHero = "KVOTHE"),
            KnownPerson("Sophie Laurent", gave = 1),
            KnownPerson("Léa", avatarHero = "KATNISS"),
            KnownPerson("Thomas", avatarHero = "HOLMES"),
        )
    }
}

package com.polyforms.shiori.shared.account

import org.junit.Assert.*
import org.junit.Test

class AvatarHeroTest {
    @Test fun portraitsRoundTripOnce() {
        val portraits = AvatarHero.Shelf.entries.flatMap { it.heroes }
        assertEquals(AvatarHero.CARL, AvatarHero.Shelf.FANTASY.heroes.first())
        assertEquals(112, portraits.size)
        assertEquals(112, portraits.toSet().size)
        portraits.forEach { assertEquals(it, AvatarHero.ofGraphQL(it.graphQLName)) }
        assertNull(AvatarHero.ofGraphQL("UNKNOWN"))
    }
}

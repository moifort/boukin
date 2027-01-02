package com.polyforms.boukin.features.influencers

import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.features.authors.AuthorListOrder
import com.polyforms.boukin.features.authors.PortraitChoice
import com.polyforms.boukin.features.friends.Friend
import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookRecommendation
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant

class RecommenderTest {
    private fun wish(origin: Wish.Origin, label: String?, friendId: String? = null) = Wish(
        id = "w", title = "Silo", authors = listOf("Hugh Howey"), format = BookFormat.BOOK, language = null, seriesName = null,
        volume = null, coverURL = null, isbn13 = null, origin = origin, originLabel = label, friendId = friendId, wishedAt = Instant.EPOCH,
    )

    private fun friend(id: String, name: String?) = Friend(userId = id, firstName = name, since = Instant.EPOCH)
    private fun friendId(recommender: Recommender?) = (recommender as? Recommender.OfFriend)?.friendId

    @Test
    fun `a scanned account opens its page on an awaited edition as on a wish`() {
        val edition = DebugFixtures.discoverAwaited[0].copy(recommendedBy = "Franck | Fantasy, LitRPG & SF", origin = Wish.Origin.SCAN)
        assertEquals(Recommender.Account("Franck | Fantasy, LitRPG & SF"), edition.recommender)
        assertEquals(Recommender.Account("@lecturesdelea"), wish(Wish.Origin.SCAN, "@lecturesdelea").recommender)
    }

    @Test
    fun `a friend opens their own page`() {
        val edition = DebugFixtures.discoverAwaited[0].copy(recommendedBy = "Camille", origin = Wish.Origin.FRIEND)
        assertEquals(edition.ownerId, friendId(edition.recommender))
        assertEquals("c-1", friendId(wish(Wish.Origin.FRIEND, "Camille", "c-1").recommender))
    }

    // Someone else than the friend at whose place it was seen: never that friend's page under another name.
    @Test
    fun `a name the reader wrote wins over the friend it came from`() {
        val edition = DebugFixtures.discoverAwaited[0].copy(
            recommendedBy = "Marie", origin = Wish.Origin.FRIEND, recommendation = BookRecommendation("Marie", "Lis-le cet été."),
        )
        assertEquals(Recommender.Account("Marie"), edition.recommender)

        val wished = wish(Wish.Origin.FRIEND, "Camille", "c-1").copy(recommendation = BookRecommendation("Marie"))
        assertEquals("Marie", wished.recommendedBy)
        assertEquals(Recommender.Account("Marie"), wished.recommender)
        // Words alone leave the friend as who recommended it.
        assertEquals("c-1", friendId(wished.copy(recommendation = BookRecommendation(comment = "Lis-le cet été.")).recommender))
    }

    @Test
    fun `any wish may be recommended`() {
        val wished = wish(Wish.Origin.DISCOVERY, null)
        assertNull(wished.recommendedBy)
        assertEquals(Recommender.Account("Marie"), wished.copy(recommendation = BookRecommendation("Marie")).recommender)
    }

    @Test
    fun `a name on a book opens the one friend who goes by it`() {
        val friends = listOf(friend("jc", "Jean-Claude"), friend("g1", "Guillaume"), friend("g2", "Guillaume"), friend("x", null))
        assertEquals("jc", friendId(Recommender.named("jean-claude", friends)))
        // Nothing says which of the two was meant.
        assertEquals(Recommender.Account("Guillaume"), Recommender.named("Guillaume", friends))
        assertEquals(Recommender.Account("@lecturesdelea"), Recommender.named("@lecturesdelea", friends))
        assertEquals(Recommender.Account(" "), Recommender.named(" ", friends))
        // A friend picked in a scan's review.
        assertEquals("jc", friendId(Recommender.Account("Jean-Claude").resolved(friends)))
    }

    @Test
    fun `nobody opens nothing`() {
        assertNull(wish(Wish.Origin.AWARD, "Hugo 2012").recommender)
        assertNull(wish(Wish.Origin.SCAN, null).recommender)
    }

    @Test
    fun `the picture of one account never stays under another name`() = runBlocking {
        val picture = "https://example.com/lea.jpg"
        val portrait = RecommenderPortrait(object : InfluencersClient {
            override suspend fun page(name: String): InfluencerPage? = null
            override suspend fun catalogue(name: String): InfluencerPage? = null
            override suspend fun list(order: AuthorListOrder) = emptyList<FollowedInfluencer>()
            override suspend fun setFavorite(name: String, favorite: Boolean) = favorite
            override suspend fun correct(name: String, correction: InfluencerCorrection): InfluencerPage? = null
            override suspend fun portraitChoices(name: String) = emptyList<PortraitChoice>()
            override suspend fun portrait(name: String) = picture.takeIf { name == "@lecturesdelea" }
        })
        portrait.load("@lecturesdelea")
        assertEquals(picture, portrait.url)
        portrait.load("Marie")
        assertNull(portrait.url)
    }
}

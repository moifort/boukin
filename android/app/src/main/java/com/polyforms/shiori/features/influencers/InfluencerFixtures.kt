package com.polyforms.shiori.features.influencers

import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.wishlist.WishlistFixtures
import com.polyforms.shiori.shared.Book
import com.polyforms.shiori.shared.BookRecommendation
import com.polyforms.shiori.shared.ReadingStatus
import java.time.Instant

/** The accounts drawn in previews and in the showcase. */
object InfluencerFixtures {
    private fun daysAgo(days: Long): Instant = Instant.now().minusSeconds(days * 86_400)

    private fun book(id: String, title: String, author: String, isbn: String, status: ReadingStatus, days: Long, rating: Double? = null) = Book(
        id = id,
        title = title,
        authors = listOf(author),
        coverURL = "https://covers.openlibrary.org/b/isbn/$isbn-L.jpg",
        status = status,
        rating = rating,
        recommendation = BookRecommendation("@lecturesdelea", null),
        addedAt = daysAgo(days),
        finishedAt = if (status == ReadingStatus.READ) daysAgo(days) else null,
        shelvedAt = daysAgo(days),
    )

    /** An account met on TikTok then Instagram: one book on the pile, two read, one dropped. */
    val page: InfluencerPage = InfluencerPage(
        handle = "@lecturesdelea",
        platforms = listOf(SocialPlatform.TIKTOK, SocialPlatform.INSTAGRAM),
        links = listOf(
            InfluencerLink(SocialPlatform.TIKTOK, "https://www.tiktok.com/@lecturesdelea"),
            InfluencerLink(SocialPlatform.INSTAGRAM, "https://www.instagram.com/lecturesdelea/"),
        ),
        accounts = listOf(
            InfluencerAccount(SocialPlatform.TIKTOK, "@lecturesdelea"),
            InfluencerAccount(SocialPlatform.INSTAGRAM, "lecturesdelea"),
        ),
        isCorrectable = true,
        biography = "Fantasy, SF et pavés qui font pleurer. Une critique chaque dimanche, depuis Lyon.",
        recommendedCount = 5,
        readCount = 2,
        toReadCount = 1,
        averageRating = 4.5,
        toRead = listOf(book("influencer-pile", "Projet Dernière Chance", "Andy Weir", "9780593135204", ReadingStatus.TO_READ, 21)),
        read = listOf(
            book("influencer-read-1", "Station Eleven", "Emily St. John Mandel", "9780804172448", ReadingStatus.READ, 10, 5.0),
            book("influencer-read-2", "Hypérion", "Dan Simmons", "9782266111560", ReadingStatus.READ, 40, 4.0),
        ),
        dropped = listOf(book("influencer-dropped", "Circe", "Madeline Miller", "9780316556347", ReadingStatus.DROPPED, 60)),
        wishlist = WishlistFixtures.wishlist.let { it.copy(wishes = it.wishes.filter { wish -> wish.id == "dune" }, awaited = emptyList()) },
    )

    /** Three accounts, met last first or A to Z. */
    fun influencers(order: AuthorListOrder): List<FollowedInfluencer> {
        val recent = listOf(
            FollowedInfluencer(page.handle, page.platforms, page.avatarURL, page.recommendedCount, page.toRead + page.read + page.dropped, page.wishlist, favorite = true),
            FollowedInfluencer("@pagesdemarie", listOf(SocialPlatform.INSTAGRAM), null, 2, page.read),
            FollowedInfluencer("Booktube Hugo", listOf(SocialPlatform.YOUTUBE), null, 1, emptyList(), page.wishlist),
        )
        return if (order != AuthorListOrder.NAME) recent else recent.sortedBy { it.handle.trimStart('@').lowercase() }
    }
}

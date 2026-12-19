import { isLookupFresh, mostRatedOf, ratingKeyOf } from '~/domain/public-rating/business-rules'
import {
  FALLBACK_STORE,
  searchAmazon,
  storeOf,
} from '~/domain/public-rating/infrastructure/amazon-search'
import {
  audibleOf,
  FALLBACK_AUDIBLE,
  searchAudible,
} from '~/domain/public-rating/infrastructure/audible-search'
import * as repository from '~/domain/public-rating/infrastructure/repository'
import type { PublicRating, RatedBook, RatingLookup } from '~/domain/public-rating/types'

export namespace PublicRatingUseCase {
  /** What readers make of a book, as Amazon rates its most rated edition — a
   *  recording as Audible's listeners rate it, Amazon's readers standing in
   *  when Audible sells none of that title: read
   *  off the shared lookup while it is fresh, the store asked otherwise — that
   *  of the book's language first, amazon.com after when it turned the search
   *  away or rated nothing of that title. Free: a store's search page, no
   *  model. Undefined when no store rated it. */
  export const ratingOf = async (
    book: RatedBook,
    now = new Date(),
  ): Promise<PublicRating | undefined> => {
    const key = ratingKeyOf(book)
    const kept = await repository.findBy(key)
    if (kept && isLookupFresh(kept, now)) return kept.rating
    const lookup = await lookedUp(key, book, now)
    // A store that could not be asked keeps the rating known before, if any.
    const saved: RatingLookup = lookup.unreachable ? { ...lookup, rating: kept?.rating } : lookup
    await repository.save(saved)
    return saved.rating
  }

  const lookedUp = async (key: string, book: RatedBook, now: Date): Promise<RatingLookup> => {
    const words = [book.title, book.author].filter(Boolean).join(' ')
    const searches = [
      ...(book.audio
        ? [...new Set([audibleOf(book.language), FALLBACK_AUDIBLE])].map(
            (domain) => () => searchAudible(domain, words, book.language),
          )
        : []),
      ...[...new Set([storeOf(book.language), FALLBACK_STORE])].map(
        (store) => () => searchAmazon(store, words),
      ),
    ]
    let reached = false
    for (const search of searches) {
      const results = await search()
      if (results === 'unreachable') continue
      reached = true
      const rating = mostRatedOf(results, book.title)
      if (rating) return { key, lookedUpAt: now, rating }
    }
    return reached ? { key, lookedUpAt: now } : { key, lookedUpAt: now, unreachable: true }
  }
}

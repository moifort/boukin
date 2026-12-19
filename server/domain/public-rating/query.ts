import { ratingKeyOf } from '~/domain/public-rating/business-rules'
import * as repository from '~/domain/public-rating/infrastructure/repository'
import type { PublicRating, RatedBook } from '~/domain/public-rating/types'

export namespace PublicRatingQuery {
  /** The rating already found for a book — by its scan, or a page that showed
   *  it — with no store asked: one document read. */
  export const kept = async (book: RatedBook): Promise<PublicRating | undefined> =>
    (await repository.findBy(ratingKeyOf(book)))?.rating
}

import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import { profileLinksOf, recommendationsRead } from '~/domain/influencer/business-rules'
import * as repository from '~/domain/influencer/infrastructure/repository'
import type { InfluencerProfile } from '~/domain/influencer/types'
import type { PersonName, UserId } from '~/domain/shared/types'

export namespace InfluencerQuery {
  /** The page of the account a recommendation names: the networks it was met
   *  on and the reader's books it recommended. Undefined when the reader holds
   *  neither a sighting of it nor a book it recommended. Two reads: the
   *  sighting, and the books by their recommender's key. */
  export const profile = async (
    userId: UserId,
    name: PersonName,
  ): Promise<InfluencerProfile | undefined> => {
    const key = recommenderKeyOf(name)
    const [sighting, books] = await Promise.all([
      repository.findBy(userId, key),
      BookQuery.recommendedBy(userId, key),
    ])
    if (!sighting && books.length === 0) return undefined
    const handle = sighting?.handle ?? books[0]?.recommendation?.recommenderName ?? name
    const platforms = sighting?.platforms ?? []
    return {
      key,
      handle,
      platforms,
      links: profileLinksOf(platforms, handle),
      recommendedCount: books.length,
      ...recommendationsRead(books),
    }
  }
}

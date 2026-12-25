import { recommenderKeyOf } from '~/domain/book/primitives'
import { BookQuery } from '~/domain/book/query'
import type { RecommenderKey } from '~/domain/book/types'
import { profileLinksOf, recommendationsRead } from '~/domain/influencer/business-rules'
import * as repository from '~/domain/influencer/infrastructure/repository'
import type { InfluencerCatalogue, InfluencerProfile } from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'
import type { PersonName, UserId } from '~/domain/shared/types'

export namespace InfluencerQuery {
  /** The page of the account a recommendation names: the networks it was met
   *  on and the reader's books it recommended. Undefined when the reader holds
   *  neither a sighting of it nor a book it recommended, on the shelf or among
   *  the `wished` ones of the wishlist, which the caller counts. Three reads:
   *  the sighting, the heart, and the books by their recommender's key. */
  export const profile = async (
    userId: UserId,
    name: PersonName,
    wished = 0,
  ): Promise<InfluencerProfile | undefined> => {
    const key = recommenderKeyOf(name)
    const [sighting, books, favorite] = await Promise.all([
      repository.findBy(userId, key),
      BookQuery.recommendedBy(userId, key),
      repository.findFavorite(userId, key),
    ])
    if (!sighting && books.length === 0 && wished === 0) return undefined
    const handle = sighting?.handle ?? books[0]?.recommendation?.recommenderName ?? name
    const platforms = sighting?.platforms ?? []
    return {
      key,
      handle,
      platforms,
      links: profileLinksOf(platforms, handle),
      sighted: sighting !== undefined,
      favorite: favorite !== undefined,
      recommendedCount: books.length + wished,
      ...recommendationsRead(books),
    }
  }

  /** What the web said of an account in this language, if anyone asked. */
  export const catalogue = (
    key: InfluencerProfile['key'],
    language: Language,
  ): Promise<InfluencerCatalogue | undefined> => repository.findCatalogue(key, language)

  /** The catalogues of these accounts in this language, in one getAll. */
  export const catalogues = (
    keys: readonly InfluencerProfile['key'][],
    language: Language,
  ): Promise<InfluencerCatalogue[]> => repository.findCatalogues(keys, language)

  /** The accounts the reader met. */
  export const sightings = (userId: UserId) => repository.findAllBy(userId)

  /** The accounts the reader hearted, by key: one query. */
  export const favoriteKeys = async (userId: UserId): Promise<Set<RecommenderKey>> =>
    new Set((await repository.findFavoritesOf(userId)).map((favorite) => favorite.key))

  /** How many accounts the reader met: one aggregation. */
  export const count = (userId: UserId): Promise<number> => repository.countBy(userId)
}

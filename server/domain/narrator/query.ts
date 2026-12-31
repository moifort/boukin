import { AuthorQuery } from '~/domain/author/query'
import type { PortraitUrl } from '~/domain/author/types'
import type { CoverUrl, NarratorName } from '~/domain/book/types'
import * as favoriteRepository from '~/domain/narrator/infrastructure/favorite-repository'
import * as repository from '~/domain/narrator/infrastructure/repository'
import type { Narrator, NarratorKey } from '~/domain/narrator/types'
import type { AuthorName, UserId } from '~/domain/shared/types'

export namespace NarratorQuery {
  /** Every face and cover the narrators' pages draw, for the copies kept of them. */
  export const imagesKept = (): Promise<(CoverUrl | PortraitUrl)[]> => repository.findImageUrls()

  export const byKey = (key: NarratorKey): Promise<Narrator | undefined> =>
    repository.findByKey(key)

  /** Several narrators at once, in one getAll: those absent are left out. */
  export const byKeys = (keys: readonly NarratorKey[]): Promise<Narrator[]> =>
    repository.findManyByKeys(keys)

  /** Portrait URLs for `keys`, served from the compact `narrator-portraits/current`
   *  index (1 read per request regardless of how many narrators are listed). */
  export const portraitsOf = (
    keys: readonly NarratorKey[],
  ): Promise<Map<NarratorKey, PortraitUrl>> =>
    keys.length === 0 ? Promise.resolve(new Map()) : repository.findPortraits(keys)

  /** The narrators the reader hearted, by key: one query a request. */
  export const favoriteKeys = async (userId: UserId): Promise<Set<NarratorKey>> =>
    new Set(
      (await favoriteRepository.findAllByUser(userId)).map((favorite) => favorite.narratorKey),
    )

  /** The face Wikipedia shows for a narrator's name, for the portrait picker.
   *  Free. Wikidata and Open Library, which an author's picker also asks,
   *  know writers only. */
  export const portraitFor = (name: NarratorName): Promise<PortraitUrl | undefined> =>
    AuthorQuery.wikipediaPortraitOf(name as string as AuthorName)
}

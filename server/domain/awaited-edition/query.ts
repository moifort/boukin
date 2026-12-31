import {
  isRecommended,
  mayTell,
  recommendedAwaitedOf,
} from '~/domain/awaited-edition/business-rules'
import * as repository from '~/domain/awaited-edition/infrastructure/repository'
import type {
  AwaitedEdition,
  AwaitedEditionId,
  AwaitedEditionView,
  EditionPassState,
  EditionWatch,
} from '~/domain/awaited-edition/types'
import type { Book, CoverUrl } from '~/domain/book/types'
import { ReleaseQuery } from '~/domain/release/query'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { isPresent } from '~/utils/input'

export namespace AwaitedEditionQuery {
  /** Every cover the awaited editions hold, for the copies kept of them. */
  export const coversKept = async (): Promise<CoverUrl[]> =>
    (await repository.findAll()).flatMap(({ source }) =>
      [source.coverUrl, source.catalogueCoverUrl].filter(isPresent),
    )

  export const byId = (userId: UserId, id: AwaitedEditionId): Promise<AwaitedEdition | undefined> =>
    repository.findById(userId, id)

  export const byUser = (userId: UserId): Promise<AwaitedEdition[]> =>
    repository.findAllByUser(userId)

  /** The editions with who recommended each named as `recommendedBy` tells
   *  it: the friend it was awaited at, else whom the scan's review named, as
   *  the reader corrected them. An edition of the reader's own shelf names
   *  nobody there: installed builds take any name on an edition with no origin
   *  for a friend's, and `recommendation` says it to the others. One
   *  getAll for every friend at once, and none for a reader who awaits only
   *  their own. */
  export const named = async <View extends AwaitedEditionView>(
    userId: UserId,
    views: readonly View[],
  ): Promise<View[]> => {
    const friendIds = [
      ...new Set(views.map((view) => view.source.ownerId).filter((id) => id !== userId)),
    ]
    const names = friendIds.length > 0 ? await UserQuery.namesOf(friendIds) : undefined
    return views.map((view) => {
      const name =
        names?.get(view.source.ownerId) ??
        (view.origin && view.recommendation?.recommenderName) ??
        view.source.recommenderName
      return name ? { ...view, recommendedBy: name } : view
    })
  }

  /** The edition a book now arriving was awaited as with someone behind it —
   *  whom the reader recorded, a friend's shelf, a scan that named who
   *  recommended it —, if it was. The releases are read only for a reader who
   *  awaits something of the kind, and only those that may tell the book. */
  export const recommendedBehind = async (
    userId: UserId,
    book: Pick<Book, 'title' | 'authors' | 'audibleAsin' | 'isbn13'>,
  ): Promise<AwaitedEdition | undefined> => {
    const recommended = (await byUser(userId)).filter(
      (edition) => isRecommended(edition) && mayTell(edition, book),
    )
    if (recommended.length === 0) return undefined
    const releases = await ReleaseQuery.byKeys(recommended.map((edition) => edition.watchKey))
    return recommendedAwaitedOf(recommended, releases, book)
  }

  export const all = (): Promise<AwaitedEdition[]> => repository.findAll()

  /** The editions awaited since a moment. */
  export const awaitedSince = (since: Date): Promise<AwaitedEdition[]> =>
    repository.findAwaitedSince(since)

  /** Every edition awaited under these watch keys, in document order. */
  export const byWatchKeys = (keys: readonly string[]): Promise<AwaitedEdition[]> =>
    repository.findByWatchKeys(keys)

  /** What the last hourly pass left for this one, if it left anything. */
  export const passState = (): Promise<EditionPassState | undefined> => repository.findPassState()

  /** The releases the web was searched for that came out between `since`
   *  and `until`, keyed by theirs: the only ones an alert can be due for. */
  export const watchesOutBetween = async (
    since: string,
    until: string,
  ): Promise<Map<string, EditionWatch>> =>
    new Map(
      (await ReleaseQuery.outBetween(since, until)).flatMap((release) =>
        release.checkedAt ? [[release.key, release as EditionWatch] as const] : [],
      ),
    )

  /** The releases under these keys the web was searched for, in one getAll,
   *  keyed by theirs: a release only described is not watched. */
  export const watches = async (keys: readonly string[]): Promise<Map<string, EditionWatch>> =>
    new Map(
      [...(await ReleaseQuery.byKeys(keys)).values()].flatMap((release) =>
        release.checkedAt ? [[release.key, release as EditionWatch] as const] : [],
      ),
    )
}

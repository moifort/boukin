import {
  editionWatchKeyOf,
  isAwaitedAs,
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

  /** These editions by watch key: each under its own, and under the one each of
   *  these books would be awaited under when it is the same work told by another
   *  title, the original or its translation (see `isAwaitedAs`). Reads what the
   *  watch found of the same author's editions and books, one document for them
   *  all; nothing when the reader awaits no other of those authors. */
  export const byWatchKey = async (
    editions: readonly AwaitedEdition[],
    books: readonly Pick<Book, 'title' | 'authors' | 'series'>[],
  ): Promise<Map<string, AwaitedEdition>> => {
    const byKey = new Map(editions.map((edition) => [edition.watchKey, edition]))
    const candidates = editions.flatMap((edition) =>
      books
        .filter((book) => mayTell(edition, { authors: book.authors }))
        .map((book) => ({
          edition,
          book,
          key: editionWatchKeyOf(book, edition.format, edition.language),
        }))
        .filter(({ key }) => !byKey.has(key)),
    )
    if (candidates.length === 0) return byKey
    const keys = [...new Set(candidates.flatMap(({ edition, key }) => [edition.watchKey, key]))]
    const [watches, overlays] = await Promise.all([
      ReleaseQuery.watchSummaries(keys),
      ReleaseQuery.viewOverlays(keys),
    ])
    const releaseAt = (key: string) => {
      const watch = watches.get(key)
      return watch && { ...overlays.get(key), ...watch }
    }
    for (const { edition, book, key } of candidates) {
      // A list names no volume: the release knows which one the book is.
      const series = book.series ?? overlays.get(key)?.series
      const volumed = { title: book.title, authors: book.authors, ...(series ? { series } : {}) }
      if (
        !byKey.has(key) &&
        isAwaitedAs(edition, releaseAt(edition.watchKey), volumed, releaseAt(key))
      )
        byKey.set(key, edition)
    }
    return byKey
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

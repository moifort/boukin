import { BookQuery } from '~/domain/book/query'
import type { Book, BookId, CoverUrl } from '~/domain/book/types'
import { editionKeyOfBook } from '~/domain/release/business-rules'
import * as repository from '~/domain/release/infrastructure/repository'
import type { Release, ReleaseOverlay, ReleaseView, WatchSummary } from '~/domain/release/types'
import { objectStore } from '~/system/object-store'
import type { SignedUrl } from '~/system/object-store/types'

export namespace ReleaseQuery {
  /** Every cover the releases draw, for the copies kept of them. */
  export const coversKept = (): Promise<CoverUrl[]> => repository.findCoverUrls()

  /** The releases under these keys, in one getAll, keyed by theirs. */
  export const byKeys = async (keys: readonly string[]): Promise<Map<string, Release>> =>
    new Map((await repository.findReleases(keys)).map((release) => [release.key, release]))

  /** Same as `byKeys`, skipping keys absent from `release-keys/current` when
   *  multiple keys are looked up together (sparse list screens). */
  export const sparseByKeys = async (keys: readonly string[]): Promise<Map<string, Release>> =>
    new Map((await repository.findSparseReleases(keys)).map((release) => [release.key, release]))

  /** Watch summaries (`checkedAt`, `found`, `foundAt`) for the requested keys,
   *  served from `edition-watches/current` in one document read when multiple
   *  keys are asked together. */
  export const watchSummaries = (keys: readonly string[]): Promise<Map<string, WatchSummary>> =>
    repository.findWatchSummaries(keys)

  /** View overlays (`descriptions`, `chosenCover`, `translation`, `series`) for
   *  the requested keys, batched across resolvers in the same turn and served
   *  from `release-overlays/current` in one document read when multiple keys
   *  are asked together. */
  export const viewOverlays = (keys: readonly string[]): Promise<Map<string, ReleaseOverlay>> =>
    repository.findViewOverlays(keys)

  /** The cover a reader picked for each edition, by its release key, for the
   *  editions that have one. One compact index document read per request. */
  export const chosenCoversOf = async (keys: readonly string[]): Promise<Map<string, CoverUrl>> => {
    if (keys.length === 0) return new Map()
    const all = await repository.findChosenCovers()
    const picked = new Map<string, CoverUrl>()
    for (const key of keys) {
      const url = all.get(key)
      if (url) picked.set(key, url)
    }
    return picked
  }

  /** The cover a reader picked for each book's edition, by book id, for the
   *  books whose edition has one: drawn over the owner's cover wherever
   *  another reader sees the book. */
  export const editionCoversOf = async (
    books: readonly Pick<Book, 'id' | 'title' | 'authors' | 'format' | 'language'>[],
  ): Promise<Map<BookId, CoverUrl>> => {
    const keys = new Map(books.map((book) => [book.id, editionKeyOfBook(book)]))
    const chosen = await chosenCoversOf([...keys.values()])
    return new Map(
      [...keys].flatMap(([id, key]) => {
        const url = chosen.get(key)
        return url ? [[id, url] as const] : []
      }),
    )
  }

  /** The address of the cover another reader's book is drawn with, in a feed
   *  or a recommendation as on its page: the one picked for its edition, else
   *  the one its owner draws (`BookQuery.coverUrlOf`). */
  export const drawnCoverOf = async (
    book: Pick<Book, 'id' | 'title' | 'authors' | 'format' | 'language'> &
      Parameters<typeof BookQuery.coverUrlOf>[0],
  ): Promise<string | undefined> =>
    (await editionCoversOf([book])).get(book.id) ?? (await BookQuery.coverUrlOf(book))

  /** The cover a release is drawn with, in a list and on its page alike: the
   *  one a reader picked by hand, else the edition's own once found, else the
   *  book shown's, else the one its page's description found. */
  export const coverUrlOf = async (view: ReleaseView): Promise<SignedUrl | CoverUrl | undefined> =>
    view.chosenCoverUrl ??
    view.coverUrl ??
    (view.coverPath ? await objectStore().downloadUrl(view.coverPath) : undefined) ??
    view.describedCoverUrl ??
    view.fallbackCoverUrl

  /** The releases found out on a day between `since` and `until`, both
   *  included, a month or a year among them. */
  export const outBetween = (since: string, until: string): Promise<Release[]> =>
    repository.findOutBetween(since, until)
}

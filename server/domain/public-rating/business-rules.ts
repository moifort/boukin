import type {
  PublicRating,
  RatedBook,
  RatingLookup,
  SearchedBook,
} from '~/domain/public-rating/types'
import { slugify } from '~/utils/slug'

const DAY_MS = 24 * 60 * 60 * 1000

/** How long a store that could not be asked waits before the next try. */
export const UNREACHABLE_KEPT_DAYS = 1

/** The book's own key, whoever asks: its title, first author and language. */
export const ratingKeyOf = (book: RatedBook): string =>
  [
    slugify(book.title),
    book.author ? slugify(book.author) : '',
    book.language,
    ...(book.audio ? ['audio'] : []),
  ].join('--')

/** Whether a lookup still answers, or the store is to be asked again: a
 *  book is looked up once — its rating, or the absence of one, stands for
 *  good — and asked again only when no store could be reached, the next day. */
export const isLookupFresh = (lookup: RatingLookup, now: Date): boolean =>
  !lookup.unreachable ||
  now.getTime() - lookup.lookedUpAt.getTime() < UNREACHABLE_KEPT_DAYS * DAY_MS

/** A boxed set, a collection, a study guide: never the book itself, however
 *  rated. */
const NOT_THE_BOOK =
  /\b(collection|box(ed)? set|books? set|bundle|coffret|study guide|summary|r[ée]sum[ée]|manga)\b|\b\d+[- ]books?\b/i

/** Whether a store's title is something else than the book: a boxed set, a
 *  collection, a study guide. */
export const isNotTheBook = (title: string): boolean => NOT_THE_BOOK.test(title)

/** A title before any subtitle: "Malice - Le Livre des Terres Bannies - Tome 1"
 *  is "Malice". */
const mainTitleOf = (title: string): string =>
  title.split(/\s*[:–—]\s+|\s+-\s+/)[0]?.trim() || title

/** The title as a search result must hold it: before any subtitle, so
 *  "Heretical Fishing: A Cozy Guide…" finds "Heretical Fishing". */
const searchedTitleOf = (title: string) => slugify(mainTitleOf(title))

/** The words a store is searched with, in turn: the whole title and the first
 *  author, then, for a title that carries a subtitle, its main title alone —
 *  a store's search finds nothing for a subtitle worded otherwise than its
 *  own, as a saga's name and volume appended to the title. */
export const searchWordsOf = (book: Pick<RatedBook, 'title' | 'author'>): string[] => [
  ...new Set(
    [book.title, mainTitleOf(book.title)].map((title) =>
      [title, book.author].filter(Boolean).join(' '),
    ),
  ),
]

/** A title without the article it opens on, so "The Dispossessed" and
 *  "Dispossessed" read alike. */
const withoutArticle = (slug: string) => slug.replace(/^(the|a|an|le|la|les|l|un|une)-/, '')

const mostRated = (results: readonly SearchedBook[]) =>
  results.reduce<SearchedBook | undefined>(
    (best, result) => (!best || result.count > best.count ? result : best),
    undefined,
  )

/** The most rated result of a search that is the book, no boxed set or study
 *  of it: among the results whose title opens on the book's first — so
 *  "Endymion" is never "The Rise of Endymion" — and only when none does, among
 *  those that hold it, as a saga's name before the volume's title. Undefined
 *  when none is. */
export const mostRatedOf = (
  results: readonly SearchedBook[],
  title: string,
): PublicRating | undefined => {
  const wanted = withoutArticle(searchedTitleOf(title))
  if (!wanted) return undefined
  const books = results
    .filter((result) => !NOT_THE_BOOK.test(result.title))
    .map((result) => ({ result, slug: withoutArticle(slugify(result.title)) }))
  const opening = books.filter(({ slug }) => slug.startsWith(wanted)).map(({ result }) => result)
  const holding = books.filter(({ slug }) => slug.includes(wanted)).map(({ result }) => result)
  const best = mostRated(opening.length > 0 ? opening : holding)
  return best && { stars: best.stars, count: best.count }
}

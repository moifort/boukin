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
 *  good — and asked again only when a source could not be, the next day. */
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

/** The words Goodreads is searched with: those of a store, and the main title
 *  alone. Its search lists five books, and a famous title followed by its
 *  author is met by five study guides "of … by …" before the book itself. */
export const goodreadsWordsOf = (book: Pick<RatedBook, 'title' | 'author'>): string[] => [
  ...new Set([...searchWordsOf(book), mainTitleOf(book.title)]),
]

/** How many readers a Goodreads rating stands on before it is preferred to
 *  Amazon's: under it, the search met a stray edition rather than the work. */
const ENOUGH_READERS = 20

export const isRatedByEnough = (rating: PublicRating): boolean => rating.count >= ENOUGH_READERS

/** A title without the article it opens on, so "The Dispossessed" and
 *  "Dispossessed" read alike. */
const withoutArticle = (slug: string) => slug.replace(/^(the|a|an|le|la|les|l|un|une)-/, '')

/** Whether a title opens on another, whole words only: "Mistborn" does not open
 *  on "Mist". */
const opensOn = (slug: string, wanted: string) => slug === wanted || slug.startsWith(`${wanted}-`)

const mostRated = (results: readonly SearchedBook[]) =>
  results.reduce<SearchedBook | undefined>(
    (best, result) => (!best || result.count > best.count ? result : best),
    undefined,
  )

/** What follows a surname without being one. */
const NAME_SUFFIXES = ['jr', 'sr', 'ii', 'iii', 'fils', 'pere']

/** The word an author is recognised by: the last of the name, initials and
 *  suffixes aside, so "Walter M. Miller Jr." is told by "miller". Undefined
 *  without an author, or for one in an alphabet the fold does not read. */
export const recognisedBy = (author: string | undefined): string | undefined =>
  slugify(author ?? '')
    .split('-')
    .filter((word) => word.length > 1 && !NAME_SUFFIXES.includes(word))
    .at(-1)

/** The results the book's own author wrote: the word they are recognised by is
 *  in the result's, so "J. R. R. Tolkien" is "John Ronald Reuel Tolkien" and
 *  "Eiichirō Oda" is "Oda Eiichiro". Leaves out the study guides, which open on
 *  the very title of the book. None when the author cannot be recognised. */
export const writtenBy = (
  results: readonly SearchedBook[],
  author: string | undefined,
): SearchedBook[] => {
  const name = recognisedBy(author)
  if (!name) return []
  return results.filter((result) =>
    slugify(result.author ?? '')
      .split('-')
      .includes(name),
  )
}

/** The most rated result of a search that is the book, no boxed set or study
 *  of it: among the results whose title opens on the book's first — so
 *  "Endymion" is never "The Rise of Endymion" — and only when none does, among
 *  those that hold it, as a saga's name before the volume's title. Any other
 *  book may hold it too, "Pierre Soulages, trois lumières" for "Les Trois
 *  Lumières": such a result is the book's when its author is, or, for a store
 *  that names none, when enough readers rated it. Undefined when none is. */
export const mostRatedOf = (
  results: readonly SearchedBook[],
  title: string,
  author?: string,
): PublicRating | undefined => {
  const wanted = withoutArticle(searchedTitleOf(title))
  if (!wanted) return undefined
  const books = results
    .filter((result) => !NOT_THE_BOOK.test(result.title))
    .map((result) => ({ result, slug: withoutArticle(slugify(result.title)) }))
  const opening = books.filter(({ slug }) => opensOn(slug, wanted)).map(({ result }) => result)
  const isTheirs = (result: SearchedBook) =>
    result.author && recognisedBy(author)
      ? writtenBy([result], author).length > 0
      : isRatedByEnough(result)
  const holding = books
    .filter(({ slug, result }) => slug.includes(wanted) && isTheirs(result))
    .map(({ result }) => result)
  const best = mostRated(opening.length > 0 ? opening : holding)
  return best && { stars: best.stars, count: best.count }
}

/** The results that open on the whole title, subtitle included, when enough
 *  readers rated one; every result otherwise. "Sweet Tooth: The Return" is
 *  itself before it is any "Sweet Tooth". */
export const namedInFull = (results: readonly SearchedBook[], title: string): SearchedBook[] => {
  const whole = slugify(title)
  const named = results.filter(
    (result) =>
      isRatedByEnough(result) &&
      !isNotTheBook(result.title) &&
      opensOn(slugify(result.title), whole),
  )
  return whole && named.length > 0 ? named : [...results]
}

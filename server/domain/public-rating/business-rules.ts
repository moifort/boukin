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

/** What a store adds to a title without naming another book, once folded: "A
 *  Novel", "Roman", "Version française", "Nouvelle édition", "L'intégrale". */
const NAMES_NO_VOLUME =
  /^(?:(?:a|an|the|l)-)?(?:novel|roman|thriller|version|integrale)\b|\bedition\b/

/** A volume's number: "Tome 3", "#3", "(3)", "(3/5)". Neither a novella's
 *  ("#2.5"), nor several volumes' ("#1-3"), nor any other number in brackets
 *  ("(13 ans)"). */
const VOLUME_NUMBER =
  /(?:\b(?:tome|t|vol|volume|book|livre|part|partie)\.?\s*|#\s*)0*(\d{1,3})\b(?![.,-]\d)|\(\s*0*(\d{1,3})\s*(?:\)|\/\s*\d+\s*\))/i

const volumeNumberOf = (title: string): number | undefined => {
  const found = VOLUME_NUMBER.exec(title)
  const number = found?.[1] ?? found?.[2]
  return number === undefined ? undefined : Number(number)
}

/** The volume a title names after its main title: its own name and its number,
 *  whichever it gives. "Hunger Games - Lever de soleil sur la moisson" names
 *  one, "Hunger Games - Tome 3 : La Révolte" both, "Dune: A Novel" none. */
const volumeNamedBy = (title: string): { name?: string; number?: number } => {
  const main = mainTitleOf(title)
  const rest = title.slice(title.indexOf(main) + main.length)
  const parts = rest.split(/\s*[:–—]\s+|\s+-\s+/).map((part) => part.trim())
  const bare = parts.find((part) => /^\d{1,3}$/.test(part))
  const number = volumeNumberOf(rest) ?? (bare === undefined ? undefined : Number(bare))
  const name = parts
    .filter((part) => part !== bare)
    .map((part) => slugify(part.replace(VOLUME_NUMBER, '')))
    .find((slug) => slug && slug !== slugify(main) && !NAMES_NO_VOLUME.test(slug))
  return { ...(name ? { name } : {}), ...(number === undefined ? {} : { number }) }
}

/** Whether a title says more than its main one of which book it is. */
export const namesVolume = (title: string): boolean => {
  const { name, number } = volumeNamedBy(title)
  return name !== undefined || number !== undefined
}

/** The saga Goodreads names in brackets after a title, "Mockingjay (The Hunger
 *  Games, #3)". */
const sagaNamedBy = (title: string): { book: string; saga: string } | undefined => {
  const named = /^(.*?)\s*\(([^()]+?)(?:,?\s*#[\d.,-]+)?\)\s*$/.exec(title)
  return named?.[1] && named[2]
    ? { book: slugify(named[1]), saga: withoutArticle(slugify(named[2])) }
    : undefined
}

/** Whether what a title opens on is the name of a saga rather than the book's:
 *  two books are filed under it, in brackets, or two volumes numbered after it,
 *  as a translation's are whose saga Goodreads files under its English name:
 *  "Le Sorceleur, Tome 2 : … (The Witcher, #0.7)". */
export const opensOnSaga = (results: readonly SearchedBook[], title: string): boolean => {
  const main = withoutArticle(searchedTitleOf(title))
  if (!main) return false
  const filed = results.flatMap((result) => {
    const named = sagaNamedBy(result.title)
    return named && named.saga === main ? [named.book] : []
  })
  const numbered = results
    .filter((result) => opensOn(withoutArticle(slugify(result.title)), main))
    .flatMap((result) => volumeNumberOf(result.title) ?? [])
  return new Set(filed).size > 1 || new Set(numbered).size > 1
}

/** The results that are the volume the title names, never another of its saga:
 *  the first "Hunger Games", the most rated, is not "Hunger Games - Lever de
 *  soleil sur la moisson". Every result when the title names no volume, or
 *  when nothing says it opens on a saga's name; none when it does and the
 *  volume is not met, since no rating is better than another book's. */
export const ofItsVolume = (
  results: readonly SearchedBook[],
  title: string,
  isSaga: boolean,
): SearchedBook[] => {
  const { name, number } = volumeNamedBy(title)
  if (!name && number === undefined) return [...results]
  const main = withoutArticle(searchedTitleOf(title))
  const holds = (result: SearchedBook, words: string) =>
    `-${slugify(result.title)}-`.includes(`-${words}-`)
  // With the main title too: "The Kingkiller Chronicle" names every volume of
  // it, where "The Name of the Wind - The Kingkiller Chronicle" is one.
  const named = name ? results.filter((result) => holds(result, name) && holds(result, main)) : []
  if (named.some((result) => isRatedByEnough(result) && !isNotTheBook(result.title))) return named
  if (!isSaga) return [...results]
  const numbered =
    number === undefined ? [] : results.filter((result) => volumeNumberOf(result.title) === number)
  return numbered.length > 0 ? numbered : named
}

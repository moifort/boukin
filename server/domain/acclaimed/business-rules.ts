import { AcclaimedKey } from '~/domain/acclaimed/primitives'
import type {
  AcclaimedBook,
  AcclaimedChart,
  AcclaimedKey as AcclaimedKeyType,
  AcclaimedView,
  ChartedBook,
  StoreChart,
} from '~/domain/acclaimed/types'
import { editionWatchKeyOf } from '~/domain/awaited-edition/business-rules'
import { keepsStory, shelfKeyOf } from '~/domain/book/copies'
import { CoverUrl } from '~/domain/book/primitives'
import type { Book, BookLanguage, Genre } from '~/domain/book/types'
import { RELEASE_FORMATS, type ReleaseFormat } from '~/domain/discovery/types'
import { isNotTheBook } from '~/domain/public-rating/business-rules'
import type { ReleaseShown } from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'

/** The charts the monthly pass reads: one Amazon category per genre a reader
 *  may be shown, in each language of the app, on the store its readers buy
 *  from. A genre absent here has no rail. */
export const STORE_CHARTS: readonly StoreChart[] = [
  {
    id: 'fr~science-fiction',
    language: 'fr',
    store: 'amazon.fr',
    node: '1381962031',
    genres: ['science-fiction'],
  },
  {
    id: 'fr~fantasy',
    language: 'fr',
    store: 'amazon.fr',
    node: '301138',
    genres: ['fantasy', 'horror'],
  },
  {
    id: 'fr~crime',
    language: 'fr',
    store: 'amazon.fr',
    node: '301134',
    genres: ['crime', 'thriller'],
  },
  { id: 'fr~romance', language: 'fr', store: 'amazon.fr', node: '302042', genres: ['romance'] },
  {
    id: 'fr~literary-fiction',
    language: 'fr',
    store: 'amazon.fr',
    node: '301132',
    genres: ['literary-fiction', 'historical-fiction'],
  },
  { id: 'fr~history', language: 'fr', store: 'amazon.fr', node: '689214031', genres: ['history'] },
  { id: 'fr~humor', language: 'fr', store: 'amazon.fr', node: '302009', genres: ['humor'] },
  {
    id: 'en~science-fiction',
    language: 'en',
    store: 'amazon.com',
    node: '16272',
    genres: ['science-fiction'],
  },
  { id: 'en~fantasy', language: 'en', store: 'amazon.com', node: '16190', genres: ['fantasy'] },
  {
    id: 'en~crime',
    language: 'en',
    store: 'amazon.com',
    node: '18',
    genres: ['crime', 'thriller'],
  },
  { id: 'en~romance', language: 'en', store: 'amazon.com', node: '23', genres: ['romance'] },
  {
    id: 'en~literary-fiction',
    language: 'en',
    store: 'amazon.com',
    node: '17',
    genres: ['literary-fiction', 'historical-fiction'],
  },
  { id: 'en~history', language: 'en', store: 'amazon.com', node: '9', genres: ['history'] },
  { id: 'en~humor', language: 'en', store: 'amazon.com', node: '86', genres: ['humor'] },
]

/** How many readers must have rated a book before their average says
 *  anything: below it, a handful of friends of the author can give five
 *  stars. */
export const MIN_RATINGS = 600

/** The average a book must reach: the top of every chart read, where most
 *  best-sellers sit between 4.3 and 4.5. */
export const MIN_STARS = 4.6

/** How many books a chart keeps, the best rated first. */
export const BOOKS_PER_CHART = 20

/** How much of a genre a reader must have read or be reading before it is
 *  taken for a taste: a single novel read by chance is not one. */
const MIN_GENRE_WEIGHT = 3

/** How many of the reader's genres the rail draws from, the most read first. */
export const MAX_GENRES = 3

/** How many books the rail shows. */
export const RAIL_SIZE = 10

/** The rail's order within a genre: the best average first, and among equal
 *  averages the one rated by the most readers. */
export const byAcclaim = (
  a: Pick<AcclaimedBook, 'stars' | 'count'>,
  b: Pick<AcclaimedBook, 'stars' | 'count'>,
): number => b.stars - a.stars || b.count - a.count

/** Whether a chart's book is acclaimed: rated by many, and highly. */
export const isAcclaimed = (book: Pick<ChartedBook, 'stars' | 'count'>): boolean =>
  book.count >= MIN_RATINGS && book.stars >= MIN_STARS

/** A later volume of a series, as a store's title numbers it: "Tome 2",
 *  "Book 3", "(4)", "T6". Offering it to a reader who never read the first
 *  would be no advice. */
export const isLaterVolume = (title: string): boolean =>
  /(?:\b(?:tome|t|vol|volume|book|livre|part|partie)\.?\s*|\()0*([2-9]|[1-9]\d+)\s*\)?(?:\s|$|[:,.\-–])/i.test(
    `${title} `,
  )

/** The title as the book is known, without what the store adds after it: a
 *  subtitle, the series and the volume. "Dune - tome 1 : Dune" is "Dune",
 *  "Silo (Silo, Tome 1)" is "Silo", "Project Hail Mary: A Novel" is "Project
 *  Hail Mary", "Fourth Wing - Version française" is "Fourth Wing". */
export const bookTitleOf = (title: string): string => {
  // A dash parts the series from its volume only when the volume follows:
  // "Hunger Games - Lever de soleil sur la moisson" is a title of its own.
  // What names the edition goes, with all that follows it: "Fourth Wing -
  // Version française: Fourth Wing, T1", "Harry Potter à l'école des sorciers
  // - Édition illustrée".
  const bare = title.replace(/\s+[-–—]\s+(?:version|[ée]dition)\b.*$/i, '')
  const series = /^(.+?)\s+-\s+(?:tome|t\.?|vol\.?|volume|book|livre)\s*\d/i.exec(bare)?.[1]
  return ((series ?? bare).split(/\s*[:–—]\s+|\s*\(/)[0] ?? bare).trim()
}

/** The language of a chart's book: a printed book's ISBN-10 names its
 *  language group (2: French, 0 and 1: English); a Kindle edition or a
 *  recording sold there is taken to be in the store's. Undefined for a book in
 *  another language, which the reader would not be offered. */
export const languageOfAsin = (asin: string, chartLanguage: Language): BookLanguage | undefined => {
  if (!/^\d{9}[\dX]$/i.test(asin)) return chartLanguage
  const group = asin[0]
  const language: BookLanguage | undefined =
    group === '2' ? 'fr' : group === '0' || group === '1' ? 'en' : undefined
  return language === chartLanguage ? language : undefined
}

/** A recording, as the chart names its binding. */
export const formatOfBinding = (binding: string | undefined): ReleaseFormat =>
  binding && /audible|audio/i.test(binding) ? 'audiobook' : 'book'

/** An ISBN-10 as the ISBN-13 it is printed as. */
export const isbn13Of = (asin: string): string | undefined => {
  if (!/^\d{9}[\dX]$/i.test(asin)) return undefined
  const body = `978${asin.slice(0, 9)}`
  const sum = [...body].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  )
  return `${body}${(10 - (sum % 10)) % 10}`
}

/** The chart's thumbnail at its full size: Amazon names the size between the
 *  image's id and its extension. */
export const coverUrlOf = (imageUrl: string | undefined): string | undefined => {
  if (!imageUrl) return undefined
  const full = imageUrl.replace(/\._[^/]*_\.(jpg|png)$/i, '.$1')
  return full.startsWith('https://') ? full : undefined
}

/** What a chart acclaims, the best rated first, each book once: rated highly
 *  by many, the printed or digital book itself — no recording, no boxed set,
 *  no later volume — in the chart's language. */
export const acclaimedOf = (
  chart: StoreChart,
  charted: readonly ChartedBook[],
): AcclaimedBook[] => {
  const seen = new Set<string>()
  return charted
    .flatMap((book): AcclaimedBook[] => {
      if (!isAcclaimed(book) || !book.author) return []
      if (formatOfBinding(book.binding) === 'audiobook') return []
      if (isNotTheBook(book.title) || isLaterVolume(book.title)) return []
      const language = languageOfAsin(book.asin, chart.language)
      if (!language) return []
      const names = namesOf(bookTitleOf(book.title), book.author)
      if (!names) return []
      const { title, author } = names
      const key = shelfKeyOf(title, author)
      const isbn13 = isbn13Of(book.asin)
      const coverUrl = coverUrlOf(book.imageUrl)
      return [
        {
          key: AcclaimedKey(key),
          title,
          authors: [author],
          language,
          format: 'book',
          stars: book.stars,
          count: book.count,
          ...(isbn13 ? { isbn13 } : {}),
          ...(coverUrl ? { coverUrl } : {}),
        },
      ]
    })
    .sort(byAcclaim)
    .filter((book) => (seen.has(book.key) ? false : (seen.add(book.key), true)))
    .slice(0, BOOKS_PER_CHART)
}

type ReadBook = Pick<Book, 'genre' | 'status' | 'rating' | 'finishedAt' | 'statusChangedAt'>

/** The genres the reader reads, the most read first: each book read or being
 *  read counts once, twice when rated four stars or more; a genre needs three
 *  to count. Ties go to the genre read last. Only the genres a chart answers
 *  for. */
export const readGenresOf = (books: readonly ReadBook[]): Genre[] => {
  const charted = new Set(STORE_CHARTS.flatMap((chart) => chart.genres))
  const weights = new Map<Genre, { weight: number; latest: number }>()
  for (const book of books) {
    if (!book.genre || !charted.has(book.genre)) continue
    if (book.status !== 'read' && book.status !== 'reading') continue
    const entry = weights.get(book.genre) ?? { weight: 0, latest: 0 }
    entry.weight += (book.rating ?? 0) >= 4 ? 2 : 1
    const at = (book.finishedAt ?? book.statusChangedAt)?.getTime() ?? 0
    entry.latest = Math.max(entry.latest, at)
    weights.set(book.genre, entry)
  }
  return [...weights.entries()]
    .filter(([, { weight }]) => weight >= MIN_GENRE_WEIGHT)
    .sort(([, a], [, b]) => b.weight - a.weight || b.latest - a.latest)
    .map(([genre]) => genre)
    .slice(0, MAX_GENRES)
}

/** The charts of these genres in the app's language, each with the reader's
 *  genre it is listed for, in the genres' order, each chart once. */
export const chartsFor = (
  genres: readonly Genre[],
  language: Language,
): { chart: StoreChart; genre: Genre }[] => {
  const seen = new Set<string>()
  return genres.flatMap((genre) =>
    STORE_CHARTS.filter(
      (chart) => chart.language === language && chart.genres.includes(genre) && !seen.has(chart.id),
    ).map((chart) => {
      seen.add(chart.id)
      return { chart, genre }
    }),
  )
}

type ShelfBook = Pick<Book, 'title' | 'authors' | 'isbn13'>

/** Whether the reader keeps the book, or wishes for it, under any record and
 *  in any format. */
export const isKept = (book: AcclaimedBook, shelf: readonly ShelfBook[]): boolean =>
  (book.isbn13 !== undefined && shelf.some((kept) => kept.isbn13 === book.isbn13)) ||
  keepsStory(shelf, { title: book.title, author: book.authors[0] })

/** The rail: the charts' books the reader neither keeps, wishes for, awaits
 *  in any format nor turned down, one genre after the other — the most read
 *  first — so no genre fills it alone, `RAIL_SIZE` at most. `shelf` holds the
 *  books and the wishes, `awaited` the watch keys of the editions awaited. */
export const railOf = (
  charts: readonly { chart: Pick<AcclaimedChart, 'books'>; genre: Genre }[],
  shelf: readonly ShelfBook[],
  dismissed: ReadonlySet<AcclaimedKeyType>,
  language: Language,
  awaited: ReadonlySet<string> = new Set(),
): AcclaimedView[] => {
  const seen = new Set<string>()
  const isAwaited = (book: AcclaimedBook) =>
    RELEASE_FORMATS.some((format) => awaited.has(editionWatchKeyOf(book, format, language)))
  const queues = charts.map(({ chart, genre }) => ({
    genre,
    books: chart.books.filter(
      (book) => !dismissed.has(book.key) && !isKept(book, shelf) && !isAwaited(book),
    ),
  }))
  const rail: AcclaimedView[] = []
  for (let round = 0; rail.length < RAIL_SIZE; round += 1) {
    const turn = queues.flatMap(({ genre, books }) =>
      books[round] ? [{ genre, book: books[round] }] : [],
    )
    if (turn.length === 0) break
    for (const { genre, book } of turn) {
      if (rail.length >= RAIL_SIZE || seen.has(book.key)) continue
      seen.add(book.key)
      rail.push({ book, genre, language, watchKey: watchKeyOf(book, language) })
    }
  }
  return rail
}

/** The edition's shared watch, as every list keys a book in a format and a
 *  language. */
export const watchKeyOf = (
  book: Pick<AcclaimedBook, 'title' | 'authors' | 'format'>,
  language: Language,
) => editionWatchKeyOf(book, book.format, language)

/** What a list draws of the book before its page is described: the chart's
 *  title, author and cover, the edition out in the store's language. */
export const releaseShownOf = (view: AcclaimedView): ReleaseShown => {
  const coverUrl = view.book.coverUrl ? safeCoverUrl(view.book.coverUrl) : undefined
  return {
    key: view.watchKey,
    seed: {
      title: view.book.title,
      authors: view.book.authors,
      format: view.book.format === 'audiobook' ? 'audiobook' : 'book',
      language: view.book.language,
      genre: view.genre,
      ...(coverUrl ? { coverUrl } : {}),
    },
    originalTitle: view.book.title,
    originalLanguage: view.book.language,
    language: view.language,
    releaseFormat: view.book.format,
    state: 'available',
    watched: false,
    ...(coverUrl ? { fallbackCoverUrl: coverUrl } : {}),
  }
}

const safeCoverUrl = (url: string) => {
  try {
    return CoverUrl(url)
  } catch {
    return undefined
  }
}

/** The chart's title and author as the app's names, or undefined when either
 *  is no name the app keeps — empty, or too long. */
const namesOf = (title: string, author: string) => {
  try {
    return { title: BookTitle(title), author: AuthorName(author) }
  } catch {
    return undefined
  }
}

import { createHash } from 'node:crypto'
import { AcclaimedKey } from '~/domain/acclaimed/primitives'
import type {
  AcclaimedBook,
  AcclaimedCandidate,
  AcclaimedChart,
  AcclaimedView,
  ChartedBook,
  ChartLanguage,
  StoreChart,
} from '~/domain/acclaimed/types'
import { editionWatchKeyOf } from '~/domain/awaited-edition/business-rules'
import { type InSeries, keepsStory, shelfKeyOf, titlesKeptOf } from '~/domain/book/copies'
import { CoverUrl } from '~/domain/book/primitives'
import type { Book, BookLanguage, Genre } from '~/domain/book/types'
import { RELEASE_FORMATS } from '~/domain/discovery/types'
import { isNotTheBook } from '~/domain/public-rating/business-rules'
import type { PublicRating } from '~/domain/public-rating/types'
import type { ReleaseShown } from '~/domain/release/types'
import type { Language } from '~/domain/shared/language'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'

/** The charts the monthly pass reads: one Apple Books + Audible category pair
 *  per genre a reader may be shown, in each language of the app. A genre absent
 *  here has no rail. */
export const STORE_CHARTS: readonly StoreChart[] = [
  {
    id: 'fr~science-fiction',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '10063',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21229020031',
    genres: ['science-fiction'],
  },
  {
    id: 'fr~fantasy',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '10044',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21229021031',
    genres: ['fantasy'],
  },
  {
    id: 'fr~horror',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '10048',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21229011031',
    genres: ['horror'],
  },
  {
    id: 'fr~crime',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '9032',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21228876031',
    genres: ['crime', 'thriller'],
  },
  {
    id: 'fr~romance',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '9003',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21228893031',
    genres: ['romance'],
  },
  {
    id: 'fr~literary-fiction',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '9031',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21228884031',
    genres: ['literary-fiction'],
  },
  {
    id: 'fr~historical-fiction',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '10047',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21229010031',
    genres: ['historical-fiction'],
  },
  {
    id: 'fr~history',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '9015',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21228890031',
    genres: ['history'],
  },
  {
    id: 'fr~humor',
    language: 'fr',
    appleCountry: 'fr',
    appleGenre: '9012',
    audibleDomain: 'api.audible.fr',
    audibleCategory: '21229012031',
    genres: ['humor'],
  },
  {
    id: 'en~science-fiction',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '10063',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18580628011',
    genres: ['science-fiction'],
  },
  {
    id: 'en~fantasy',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '10044',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18580607011',
    genres: ['fantasy'],
  },
  {
    id: 'en~horror',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '10048',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18574490011',
    genres: ['horror'],
  },
  {
    id: 'en~crime',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '9032',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18574597011',
    genres: ['crime', 'thriller'],
  },
  {
    id: 'en~romance',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '9003',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18580518011',
    genres: ['romance'],
  },
  {
    id: 'en~literary-fiction',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '9031',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18574426011',
    genres: ['literary-fiction'],
  },
  {
    id: 'en~historical-fiction',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '10047',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18574482011',
    genres: ['historical-fiction'],
  },
  {
    id: 'en~history',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '9015',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18573518011',
    genres: ['history'],
  },
  {
    id: 'en~humor',
    language: 'en',
    appleCountry: 'us',
    appleGenre: '9012',
    audibleDomain: 'api.audible.com',
    audibleCategory: '18574496011',
    genres: ['humor'],
  },
]

/** How many votes a popular book stands on: more than 500 readers of Goodreads
 *  or Amazon, or else 100 of Audible's listeners, who are far fewer. */
const READERS_ABOVE = 500
const MIN_LISTENERS = 100

/** The least those readers may rate it, out of five: many votes make a book
 *  known, not liked. */
const MIN_READERS_STARS = 4.3

/** Per-source acclaim floors, which choose the books whose votes are asked: Apple Books quantizes averages to 0.5 stars and
 *  carries ~10x fewer French ratings than US, while Audible reports 0.1-star
 *  precision with deep rating counts in both markets. */
const ACCLAIM_FLOORS = {
  apple: {
    fr: { minStars: 4.5, minRatings: 20 },
    en: { minStars: 4.5, minRatings: 200 },
  },
  audible: {
    fr: { minStars: 4.6, minRatings: MIN_LISTENERS },
    en: { minStars: 4.6, minRatings: MIN_LISTENERS },
  },
} as const

/** Bayesian smoothing parameters so a 20-rating 5.0 never outranks a 1,200-
 *  rating 4.9 classic. */
const PRIOR_STARS = 4.3
const PRIOR_WEIGHT: Record<ChartLanguage, number> = { fr: 50, en: 300 }

/** How many books a chart keeps, the best rated first. */
export const BOOKS_PER_CHART = 20

/** How many acclaimed books have their readers' votes asked: twice what a chart
 *  keeps, for those too few readers voted for. */
const CANDIDATES_PER_CHART = 40

/** How much of a genre a reader must have read or be reading before it is
 *  taken for a taste: a single novel read by chance is not one. */
const MIN_GENRE_WEIGHT = 3

/** How many of the reader's genres the rail draws from, the most read first. */
export const MAX_GENRES = 3

/** How many books the rail shows. */
export const RAIL_SIZE = 10

/** How many books a chart must offer a reader to be worth opening a page on. */
export const MIN_CHART_TO_EXPLORE = 5

/** Confidence-weighted acclaim score: balances high averages with rating depth. */
export const acclaimScoreOf = (
  book: Pick<AcclaimedBook, 'stars' | 'count'>,
  language: ChartLanguage = 'fr',
): number => {
  const m = PRIOR_WEIGHT[language]
  return (book.count * book.stars + m * PRIOR_STARS) / (book.count + m)
}

/** The rail's order within a genre: highest confidence-weighted score first,
 *  then raw stars, then rating count. */
export const byAcclaim = (
  a: Pick<AcclaimedBook, 'stars' | 'count'>,
  b: Pick<AcclaimedBook, 'stars' | 'count'>,
  language: ChartLanguage = 'fr',
): number =>
  acclaimScoreOf(b, language) - acclaimScoreOf(a, language) ||
  b.stars - a.stars ||
  b.count - a.count

/** Whether Audible's listeners alone rate it: far fewer than a book's readers,
 *  so it comes after every book Goodreads or Amazon rates. */
const isRatedByListeners = (book: Pick<AcclaimedBook, 'source'>) => book.source === 'audible'

/** The order a chart keeps its books in: those their readers rate, then those
 *  Audible's listeners do, the most acclaimed first in each. */
export const byReadersThenAcclaim = (
  a: Pick<AcclaimedBook, 'stars' | 'count' | 'source'>,
  b: Pick<AcclaimedBook, 'stars' | 'count' | 'source'>,
  language: ChartLanguage = 'fr',
): number =>
  Number(isRatedByListeners(a)) - Number(isRatedByListeners(b)) || byAcclaim(a, b, language)

/** Whether a chart's book is acclaimed on its source and market. */
export const isAcclaimed = (
  book: Pick<ChartedBook, 'source' | 'stars' | 'count'>,
  language: ChartLanguage,
): boolean => {
  const floor = ACCLAIM_FLOORS[book.source][language]
  return book.count >= floor.minRatings && book.stars >= floor.minStars
}

/** A later volume of a series, as a store's title numbers it: "Tome 2",
 *  "Book 3", "(4)", "(2 of 3)", "T6", "#2", "Recueil 5", "Dôme 2". Offering it
 *  to a reader who never read the first would be no advice. A year or a period
 *  in brackets is no volume: "Témoignages de déportés (1942-1945)". */
export const isLaterVolume = (title: string): boolean =>
  /\s[2-9]$/.test(bookTitleOf(title)) ||
  /\(\s*0*(?:[2-9]|[1-9]\d)\s*(?:\)|\/|(?:of|sur)\b)/i.test(title) ||
  /(?:\b(?:tome|t|vol|volume|book|livre|part|partie|recueil)\.?\s*|#\s*)0*([2-9]|[1-9]\d+)\s*\)?(?:\s|$|[:,.\-–])/i.test(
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

/** Language of a chart book from its explicit API language or its ISBN-13
 *  language group (`9782` = French, `9780`/`9781` = English). Returns undefined
 *  when the book belongs to another language so foreign editions sold on a
 *  local store are excluded. */
export const languageOfChartedBook = (
  book: Pick<ChartedBook, 'language' | 'isbn13'>,
  chartLanguage: ChartLanguage,
): BookLanguage | undefined => {
  if (book.language) return book.language === chartLanguage ? book.language : undefined
  if (book.isbn13 && /^97[89]\d{10}$/.test(book.isbn13)) {
    const group = book.isbn13[3]
    const language: BookLanguage | undefined =
      group === '2' ? 'fr' : group === '0' || group === '1' ? 'en' : undefined
    if (language) return language === chartLanguage ? language : undefined
  }
  return chartLanguage
}

/** What a chart acclaims, best confidence-weighted rating first, each book
 *  once: highly rated by enough readers, the work itself — no boxed set, no
 *  later volume (by title or series metadata) — in the chart's language. When
 *  both Apple Books and Audible list the same work, keeps the stronger rating
 *  while preserving the ISBN-13 and cover if available. */
export const acclaimedOf = (
  chart: StoreChart,
  charted: readonly ChartedBook[],
): AcclaimedCandidate[] => {
  const candidates = charted
    .flatMap((book): AcclaimedCandidate[] => {
      if (!isAcclaimed(book, chart.language) || !book.author) return []
      if (book.seriesSequence !== undefined && book.seriesSequence > 1) return []
      if (isNotTheBook(book.title) || isLaterVolume(book.title)) return []
      const language = languageOfChartedBook(book, chart.language)
      if (!language) return []
      const names = namesOf(bookTitleOf(book.title), book.author)
      if (!names) return []
      const { title, author } = names
      const key = shelfKeyOf(title, author)
      const coverUrl = book.imageUrl?.startsWith('https://') ? book.imageUrl : undefined
      return [
        {
          key: AcclaimedKey(key),
          title,
          authors: [author],
          language,
          format: 'book',
          stars: book.stars,
          count: book.count,
          ...(book.source === 'audible'
            ? { listeners: { stars: book.stars, count: book.count } }
            : {}),
          ...(book.isbn13 ? { isbn13: book.isbn13 } : {}),
          ...(coverUrl ? { coverUrl } : {}),
        },
      ]
    })
    .sort((a, b) => byAcclaim(a, b, chart.language))

  const merged = new Map<string, AcclaimedCandidate>()
  for (const book of candidates) {
    const kept = merged.get(book.key)
    if (!kept) {
      merged.set(book.key, book)
    } else {
      merged.set(book.key, {
        ...kept,
        ...(kept.listeners ? {} : book.listeners ? { listeners: book.listeners } : {}),
        ...(kept.isbn13 ? {} : book.isbn13 ? { isbn13: book.isbn13 } : {}),
        ...(kept.coverUrl ? {} : book.coverUrl ? { coverUrl: book.coverUrl } : {}),
      })
    }
  }
  return [...merged.values()].slice(0, CANDIDATES_PER_CHART)
}

/** The book as its readers rate it, as its page does: by Goodreads' readers or
 *  Amazon's customers when more than 500 voted, else by Audible's listeners from
 *  100 on. Undefined when too few voted anywhere, or when those readers rate it
 *  under 4.3: the listeners never make up for what more readers think. */
export const ratedByReaders = (
  { listeners, ...book }: AcclaimedCandidate,
  readers: PublicRating | undefined,
): AcclaimedBook | undefined => {
  const rated = ((): AcclaimedBook | undefined => {
    if (readers?.source && readers.source !== 'audible' && readers.count > READERS_ABOVE)
      return { ...book, stars: readers.stars, count: readers.count, source: readers.source }
    if (listeners && listeners.count >= MIN_LISTENERS)
      return { ...book, ...listeners, source: 'audible' }
    return undefined
  })()
  return rated && rated.stars >= MIN_READERS_STARS ? rated : undefined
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

/** The charts that fill a rail the reader's own genres leave short, each under
 *  its own genre: every other one of the language, in an order drawn for the
 *  reader and the month, so the rail keeps its books from one opening to the
 *  next and changes with the charts. */
export const fillersFor = (
  userId: UserId,
  own: readonly { chart: Pick<StoreChart, 'id'> }[],
  language: Language,
  now: Date,
): { chart: StoreChart; genre: Genre }[] => {
  const taken = new Set(own.map(({ chart }) => chart.id))
  const drawn = (chart: StoreChart) =>
    createHash('sha1')
      .update(`${userId}~${now.toISOString().slice(0, 7)}~${chart.id}`)
      .digest('hex')
  return STORE_CHARTS.filter((chart) => chart.language === language && !taken.has(chart.id))
    .map((chart) => ({ chart, rank: drawn(chart) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : 1))
    .flatMap(({ chart }) => (chart.genres[0] ? [{ chart, genre: chart.genres[0] }] : []))
}

/** The rail filled up to `size` from other genres, a few at a time
 *  (`MAX_GENRES`): the next ones only when those had too little to offer. The
 *  books Audible's listeners alone rate are taken last from them, and close the
 *  rail whatever their genre. */
export const filledRail = (
  rail: readonly AcclaimedView[],
  fillers: readonly { chart: Pick<AcclaimedChart, 'books'>; genre: Genre }[],
  offer: (
    charts: readonly { chart: Pick<AcclaimedChart, 'books'>; genre: Genre }[],
    size: number,
    shown: ReadonlySet<string>,
  ) => AcclaimedView[],
  size = RAIL_SIZE,
): AcclaimedView[] => {
  const filled = [...rail]
  for (const ofListeners of [false, true]) {
    const charts = fillers.map(({ chart, genre }) => ({
      chart: { books: chart.books.filter((book) => isRatedByListeners(book) === ofListeners) },
      genre,
    }))
    for (let from = 0; from < charts.length && filled.length < size; from += MAX_GENRES)
      filled.push(
        ...offer(
          charts.slice(from, from + MAX_GENRES),
          size - filled.length,
          new Set(filled.map(({ book }) => book.key)),
        ),
      )
  }
  return [
    ...filled.filter(({ book }) => !isRatedByListeners(book)),
    ...filled.filter(({ book }) => isRatedByListeners(book)),
  ]
}

type ShelfBook = Pick<Book, 'title' | 'authors' | 'isbn13'> & InSeries

/** Whether the reader keeps the book, or wishes for it, under any record and
 *  in any format. */
export const isKept = (book: AcclaimedBook, shelf: readonly ShelfBook[]): boolean =>
  (book.isbn13 !== undefined && shelf.some((kept) => kept.isbn13 === book.isbn13)) ||
  keepsStory(
    shelf.flatMap((kept) => titlesKeptOf(kept).map((title) => ({ title, authors: kept.authors }))),
    { title: book.title, author: book.authors[0] },
  )

/** The chart each genre may be explored through, by its id: one of those kept
 *  that still offers the reader `MIN_CHART_TO_EXPLORE` books. Two genres one
 *  chart answers for name the same. */
export const explorableChartsOf = (
  kept: readonly Pick<AcclaimedChart, 'id' | 'books'>[],
  shelf: readonly ShelfBook[],
  language: Language,
): Map<Genre, string> => {
  const byId = new Map(kept.map((chart) => [chart.id, chart.books]))
  const offersEnough = (books: readonly AcclaimedBook[]) => {
    let offered = 0
    return books.some((book) => !isKept(book, shelf) && ++offered >= MIN_CHART_TO_EXPLORE)
  }
  return new Map(
    STORE_CHARTS.filter(
      (chart) => chart.language === language && offersEnough(byId.get(chart.id) ?? []),
    ).flatMap((chart) => chart.genres.map((genre) => [genre, chart.id] as const)),
  )
}

/** The rail: the charts' books the reader neither keeps, wishes for, awaits
 *  in any format nor turned down, one genre after the other — the most read
 *  first — so no genre fills it alone, `size` at most. The books Audible's
 *  listeners alone rate come once the others are shown. `shelf` holds the
 *  books and the wishes, `awaited` the watch keys of the editions awaited. */
export const railOf = (
  charts: readonly { chart: Pick<AcclaimedChart, 'books'>; genre: Genre }[],
  shelf: readonly ShelfBook[],
  dismissed: ReadonlySet<string>,
  language: Language,
  awaited: ReadonlySet<string> = new Set(),
  size = RAIL_SIZE,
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
  for (const ofListeners of [false, true]) {
    const rated = queues.map(({ genre, books }) => ({
      genre,
      books: books.filter((book) => isRatedByListeners(book) === ofListeners),
    }))
    for (let round = 0; rail.length < size; round += 1) {
      const turn = rated.flatMap(({ genre, books }) =>
        books[round] ? [{ genre, book: books[round] }] : [],
      )
      if (turn.length === 0) break
      for (const { genre, book } of turn) {
        if (rail.length >= size || seen.has(book.key)) continue
        seen.add(book.key)
        rail.push({ book, genre, language, watchKey: watchKeyOf(book, language) })
      }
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

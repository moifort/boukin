import type { Brand } from 'ts-brand'
import type { BookLanguage, Genre } from '~/domain/book/types'
import type { ReleaseFormat } from '~/domain/discovery/types'
import type { RatingSource } from '~/domain/public-rating/types'
import type { Language } from '~/domain/shared/language'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'

/** `shelfKeyOf(title, first author)` of a book a store's chart acclaims: becomes
 *  part of the Firestore document id in `acclaimed-dismissals/{userId}~{key}`. */
export type AcclaimedKey = Brand<string, 'AcclaimedKey'>

/** The app's languages a store's chart is read in. A reader of another one is
 *  shown no popular books. */
export type ChartLanguage = Extract<Language, 'fr' | 'en'>

/** One store chart for a genre, in the app's language a reader is shown it in:
 *  Apple Books top-paid ebooks paired with Audible's public best-sellers API. */
export type StoreChart = {
  /** `{language}~{id}`: the chart's document id. */
  id: string
  language: ChartLanguage
  /** Apple Books storefront country code (`fr`, `us`). */
  appleCountry: string
  /** Apple Books genre id for the top-paid ebooks RSS feed. */
  appleGenre: string
  /** Audible public catalogue API host (`api.audible.fr`, `api.audible.com`). */
  audibleDomain: string
  /** Audible category id for best-selling unabridged books. */
  audibleCategory: string
  /** The reader's genres the chart answers for, its own first: the one the
   *  cover's foot names. */
  genres: readonly Genre[]
}

export type ChartSource = 'apple' | 'audible'

/** One book of a store chart as its API lists it, rated. */
export type ChartedBook = {
  source: ChartSource
  title: string
  author?: string
  stars: number
  count: number
  /** Explicit language reported by the store API, when available. */
  language?: BookLanguage
  /** Printed ISBN-13 when known (e.g. from Apple Books cover metadata). */
  isbn13?: string
  imageUrl?: string
  /** Series volume number reported structurally by the store API. */
  seriesSequence?: number
}

/** A book a chart acclaims: rated highly by many of the store's readers, the
 *  book itself — no boxed set, no later volume — in the chart's language. */
export type AcclaimedBook = {
  key: AcclaimedKey
  title: BookTitle
  authors: AuthorName[]
  language: BookLanguage
  format: ReleaseFormat
  /** The average out of five and how many rated it, by the readers of
   *  `source`. */
  stars: number
  count: number
  /** Whose readers rated it. Absent on a chart kept before it was recorded. */
  source?: RatingSource
  /** The ISBN-13 of a printed edition, to tell it from the reader's copy. */
  isbn13?: string
  coverUrl?: string
}

/** A book the stores of a chart acclaim, before its readers' votes are asked:
 *  `stars` and `count` are the store's own. */
export type AcclaimedCandidate = Omit<AcclaimedBook, 'source'> & {
  /** What Audible's listeners make of it, when its best-sellers list it. */
  listeners?: { stars: number; count: number }
}

/** What the monthly pass kept of one chart. Shared by every reader, naming
 *  nobody: one document per chart, written whole. */
export type AcclaimedChart = {
  id: string
  language: Language
  genres: Genre[]
  books: AcclaimedBook[]
  readAt: Date
  /** The reading that kept it, `CHART_READING` when current: absent on a chart
   *  read before the first change to how a chart is read. */
  reading?: number
}

/** An acclaimed book the reader turned down: left out of their rail until they
 *  take it back. */
export type AcclaimedDismissal = {
  userId: UserId
  key: AcclaimedKey
  dismissedAt: Date
}

/** An acclaimed book as one reader is shown it: the genre of theirs it is
 *  listed for, and the edition's shared watch. */
export type AcclaimedView = {
  book: AcclaimedBook
  genre: Genre
  language: Language
  watchKey: string
}

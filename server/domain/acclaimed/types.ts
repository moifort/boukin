import type { Brand } from 'ts-brand'
import type { BookLanguage, Genre } from '~/domain/book/types'
import type { ReleaseFormat } from '~/domain/discovery/types'
import type { Language } from '~/domain/shared/language'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'

/** `shelfKeyOf(title, first author)` of a book a store's chart acclaims: becomes
 *  part of the Firestore document id in `acclaimed-dismissals/{userId}~{key}`. */
export type AcclaimedKey = Brand<string, 'AcclaimedKey'>

/** One store's best-seller chart for a genre, in the app's language a reader
 *  is shown it in: Amazon's page of a category, as Amazon's readers rate it. */
export type StoreChart = {
  /** `{language}~{id}`: the chart's document id. */
  id: string
  language: Language
  /** The store the chart is read from: `amazon.fr`, `amazon.com`. */
  store: string
  /** Amazon's category node. */
  node: string
  /** The reader's genres the chart answers for, its own first: the one the
   *  cover's foot names. */
  genres: readonly Genre[]
}

/** One book of a chart as its page lists it, rated. */
export type ChartedBook = {
  /** Amazon's id: the ISBN-10 of a printed book, a `B0…` of a Kindle edition
   *  or a recording. */
  asin: string
  title: string
  author?: string
  /** "Poche", "Paperback", "Livres audio Audible", "Audible Audiobook". */
  binding?: string
  stars: number
  count: number
  imageUrl?: string
}

/** A book a chart acclaims: rated highly by many of the store's readers, the
 *  book itself — no boxed set, no later volume — in the chart's language. */
export type AcclaimedBook = {
  key: AcclaimedKey
  title: BookTitle
  authors: AuthorName[]
  language: BookLanguage
  format: ReleaseFormat
  /** The average out of five and how many rated it, as the chart lists it. */
  stars: number
  count: number
  /** The ISBN-13 of a printed edition, to tell it from the reader's copy. */
  isbn13?: string
  coverUrl?: string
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

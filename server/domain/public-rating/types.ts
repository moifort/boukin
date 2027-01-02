import type { BookLanguage } from '~/domain/book/types'

/** What readers make of a book: the average out of five and how many rated it.
 *  Goodreads pools the ratings of every edition of a work, translations
 *  included; an Amazon store, which stands in, those of every format of an
 *  edition. The most rated result of a search is the book most readers mean. */
export type PublicRating = {
  stars: number
  count: number
  /** Whose readers rated it: what its line shows the logo of. */
  source?: RatingSource
}

export type RatingSource = 'goodreads' | 'amazon' | 'audible'

/** One book as a search names it: its title and first author, in the language
 *  whose store is asked. The original's when the page knows it, so a
 *  translation shows what the book's own readers think. */
export type RatedBook = {
  title: string
  author?: string
  language: BookLanguage
  /** A recording: rated by Audible's listeners, the book's readers only when
   *  Audible sells no such recording. */
  audio?: boolean
}

/** What a search of the stores said of one book, kept for every reader:
 *  shared, holding no reference to anybody, keyed on the book. */
export type RatingLookup = {
  key: string
  lookedUpAt: Date
  /** Absent when no store rated a book of that title. */
  rating?: PublicRating
  /** Goodreads could not be asked, or no source that could rated it: looked up
   *  again the next day rather than never. */
  unreachable?: true
}

/** One result of a store's search, as the page lists it. */
export type SearchedBook = {
  title: string
  /** Who wrote it, where the search says so in a field of its own. */
  author?: string
  stars: number
  count: number
}

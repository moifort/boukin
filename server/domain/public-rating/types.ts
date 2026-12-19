import type { BookLanguage } from '~/domain/book/types'

/** What readers make of a book, as an Amazon store rates it: the average out
 *  of five and how many rated it. Amazon pools the ratings of every format of
 *  an edition — hardback, paperback, Kindle — so the most rated result of a
 *  search is the edition most readers bought. */
export type PublicRating = {
  stars: number
  count: number
}

/** One book as a search names it: its title and first author, in the language
 *  whose store is asked. The original's when the page knows it, so a
 *  translation shows what the book's own readers think. */
export type RatedBook = {
  title: string
  author?: string
  language: BookLanguage
  /** A recording: rated by Audible's listeners, Amazon's readers only when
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
  /** No store could be asked: looked up again the next day rather than a
   *  month later. */
  unreachable?: true
}

/** One result of a store's search, as the page lists it. */
export type SearchedBook = {
  title: string
  stars: number
  count: number
}

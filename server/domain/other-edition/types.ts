import type { BookLanguage } from '~/domain/book/types'
import type { AudibleAsin } from '~/domain/shared/types'

/** The other way to take a book: its recording for a book read, its printed
 *  edition for a recording. */
export type OtherFormat = 'audiobook' | 'book'

/** The edition sought, as a catalogue names it: same story, same language. */
export type SoughtEdition = {
  title: string
  author: string
  language: BookLanguage
  format: OtherFormat
  /** False for a volume titled after its saga, its number in the title
   *  ("Primal Hunter 4"): a recording numbered 1 is then another volume. */
  isWholeTitle: boolean
}

/** What the catalogues said of one edition sought, kept for every reader:
 *  shared, holding no reference to anybody, keyed on the book. */
export type EditionLookup = {
  key: string
  lookedUpAt: Date
  /** Whether the edition exists. */
  isSold: boolean
  /** The recording's, in the Audible store of its language. */
  asin?: AudibleAsin
  /** No catalogue that could be asked knows it, and one could not be: asked
   *  again the next day. */
  unreachable?: true
}

export type EditionStore = 'audible' | 'amazon'

/** Where the other edition of a reader's book is sold. */
export type OtherEdition = {
  store: EditionStore
  url: string
  /** Whether the reader already holds a book in that format: what tells one
   *  worth pointing it out to. */
  takesFormat: boolean
}

import type { Brand } from 'ts-brand'
import type { BookFormat, BookId, BookLanguage, Isbn13, Publisher } from '~/domain/book/types'
import type { SeriesName, VolumeNumber } from '~/domain/series/types'
import type { AuthorName, BookTitle, UserId } from '~/domain/shared/types'

/** What a reader says is wrong with a book's page, as the app offers it. */
export const DATA_PROBLEMS = [
  'missing-series',
  'wrong-series',
  'wrong-book',
  'wrong-synopsis',
  'wrong-cover',
  'wrong-details',
  'other',
] as const
export type DataProblem = (typeof DATA_PROBLEMS)[number]

/** Where the page was opened: a book of the reader's library, a friend's,
 *  or one nobody here holds (Découvrir, an author, a release, a wish). */
export const DATA_REPORT_PLACES = ['library', 'friend', 'discovery'] as const
export type DataReportPlace = (typeof DATA_REPORT_PLACES)[number]

/** What the reader wrote of the problem: required with `other`. */
export type DataReportNote = Brand<string, 'DataReportNote'>

/** Where a report stands: open until the nightly catch-up looked at it. */
export type DataReportStatus = 'open' | 'fixed' | 'dismissed'

/** The book as its page showed it when it was reported: what the catch-up
 *  starts from, since the page may since have changed. */
export type ReportedBook = {
  /** The record, for a book of a library (the reader's or a friend's). */
  bookId?: BookId
  /** The shared release, for a book nobody here holds. */
  releaseKey?: string
  title: BookTitle
  authors: AuthorName[]
  format?: BookFormat
  language?: BookLanguage
  seriesName?: SeriesName
  volume?: VolumeNumber
  isbn13?: Isbn13
  publisher?: Publisher
}

/** One reader's word that a book's page is wrong. Kept apart from the books
 *  and the releases it is about, flat, naming its reader; read and answered
 *  by the nightly data catch-up, never by the app. */
export type DataReport = {
  userId: UserId
  problem: DataProblem
  note?: DataReportNote
  place: DataReportPlace
  book: ReportedBook
  reportedAt: Date
  status: DataReportStatus
  /** What the catch-up found and did, once it looked. */
  verdict?: string
  handledAt?: Date
}

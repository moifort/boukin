import { localDateOf } from '~/domain/analytics/business-rules'
import type { TimeZone } from '~/domain/analytics/types'
import type { Book, BookFormat } from '~/domain/book/types'
import { EXPORT_COLUMNS, type ExportRow } from '~/domain/library-export/types'
import type { Wish } from '~/domain/wish/types'
import { csvOf } from '~/utils/csv'

/** The formats as the file writes them: in English, whatever the names the
 *  records keep. */
const EXPORTED_FORMATS: Record<BookFormat, string> = {
  book: 'book',
  audiobook: 'audiobook',
  'bande-dessinee': 'graphic-novel',
  comic: 'comic',
  manga: 'manga',
}

const listed = (values: readonly string[]) => values.join(';')

/** The reader's whole library as one CSV: every book, the ones kept to
 *  themselves included, then every wish under the status `wishlist`. Dates are
 *  the reader's own days, so they need the zone they live in. */
export const libraryCsvOf = (
  books: readonly Book[],
  wishes: readonly Wish[],
  timeZone: TimeZone,
): string => {
  const day = (date: Date | undefined) => date && localDateOf(date, timeZone)
  const rows: ExportRow[] = [
    ...books.map((book) => ({
      title: book.title,
      authors: listed(book.authors),
      series: book.series?.name,
      volume: book.series?.volume,
      format: EXPORTED_FORMATS[book.format],
      genre: book.genre,
      language: book.language,
      status: book.status,
      rating: book.rating,
      isbn13: book.isbn13,
      kindle_asin: book.kindleAsin,
      audible_asin: book.audibleAsin,
      media: listed(book.media),
      favorite: book.favorite === true,
      note: book.note,
      publisher: book.publisher,
      first_published_year: book.firstPublishedIn,
      pages: book.pageCount,
      duration_minutes: book.durationMinutes,
      narrators: listed(book.narrators),
      recommended_by: book.recommendation?.recommenderName,
      gifted_by: book.gift?.giverName,
      added_at: day(book.addedAt),
      started_at: day(book.startedAt),
      finished_at: day(book.finishedAt),
    })),
    ...wishes.map((wish) => ({
      title: wish.title,
      authors: listed(wish.authors),
      series: wish.series?.name,
      volume: wish.series?.volume,
      format: EXPORTED_FORMATS[wish.format],
      genre: wish.genre,
      language: wish.language,
      status: 'wishlist',
      isbn13: wish.isbn13,
      favorite: false,
      added_at: day(wish.wishedAt),
    })),
  ]
  return csvOf([
    EXPORT_COLUMNS,
    ...rows.map((row) => EXPORT_COLUMNS.map((column) => String(row[column] ?? ''))),
  ])
}

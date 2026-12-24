import type { UserId } from '~/domain/shared/types'

/** The columns of the exported file, in order. Other apps read them by name:
 *  a heading or a fixed value, once shipped, never changes. */
export const EXPORT_COLUMNS = [
  'title',
  'authors',
  'series',
  'volume',
  'format',
  'genre',
  'language',
  'status',
  'rating',
  'isbn13',
  'kindle_asin',
  'audible_asin',
  'media',
  'favorite',
  'note',
  'publisher',
  'first_published_year',
  'pages',
  'duration_minutes',
  'narrators',
  'recommended_by',
  'gifted_by',
  'added_at',
  'started_at',
  'finished_at',
] as const
export type ExportColumn = (typeof EXPORT_COLUMNS)[number]

/** One line of the file: a column left out is written empty. */
export type ExportRow = Partial<Record<ExportColumn, string | number | boolean>>

/** The export asked for: whose library, each field read only when selected. */
export type LibraryExportRequest = { userId: UserId }

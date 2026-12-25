/** Facts gathered on 2026-12-25 by the data catch-up pass, keyed by work as
 *  the records hold them: title, authors, edition language and format. Public
 *  bibliographic facts only — no reader, no record id. The genre and the year
 *  are those of the review BookTrib published on the day the novel came out
 *  (booktrib.com/2026/11/17/peculiar-stars-rebecca-yarros). The record is a
 *  Kindle ebook and the sources describe hardcovers, so no ISBN, page count or
 *  publisher. Read by migration 93 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Peculiar Stars | Rebecca Yarros | en | book': {
    genre: 'romance',
    year: 2026,
  },
}

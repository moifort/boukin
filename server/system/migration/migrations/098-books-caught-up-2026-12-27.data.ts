/** Facts gathered on 2026-12-27 by the data catch-up pass, keyed by work as
 *  the records hold them: title, authors, edition language and format. Public
 *  bibliographic facts only — no reader, no record id. The year and the
 *  publisher are those Google Books (id K0cUEgAAQBAJ) and OverDrive
 *  (cincinnatilibrary.overdrive.com/media/13679183) both give; the genre and
 *  subgenres are those of the novel's shop listings, the Kindle one included
 *  (amazon.ca, B0GPY4FKBG). The record is a Kindle ebook and the page count
 *  found is a paperback's, so no ISBN or page count; only the publisher's
 *  blurb tells the plot, so no synopsis. Read by migration 98 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Blood of Truth and Traitors: A Dark Enemies To Lovers Fantasy Romance Novel | Aria Ashbrook | en | book':
    {
      genre: 'fantasy',
      subgenres: ['Romantasy', 'Enemies to Lovers', 'Slow Burn'],
      year: 2026,
      publisher: 'Hellhound Press Limited',
    },
}

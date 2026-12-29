/** Facts gathered on 2026-12-28 by the data catch-up pass. Public
 *  bibliographic facts only — no reader, no record id. Read by migration 103
 *  alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

/** Keyed by work as the records hold them: title, authors, edition language and
 *  format. Both are Kindle ebooks, so no ISBN or page count, and no source names
 *  the publisher of the Kindle edition. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // Genres and plot: goodreads.com/book/show/59417433 and the reviews of
  // allbookstores.com (9781539082422). Year: released on 2016-10-13
  // (goodreads.com/book/show/31549837); the 2021 date shown elsewhere is a later
  // edition's.
  'A Love Letter to Whiskey | Kandi Steiner | en | book': {
    genre: 'romance',
    subgenres: ['Contemporary Romance', 'Friends to Lovers', 'Second Chance'],
    year: 2016,
    synopsis: {
      en: 'B Kennedy meets Jamie Shaw in high school, but he starts dating her friend Jenna. For more than ten years the two keep finding and losing each other, always at the wrong moment. B calls him Whiskey, because she craves him like a drink she cannot give up.',
      fr: 'B Kennedy rencontre Jamie Shaw au lycée, mais il commence à sortir avec son amie Jenna. Pendant plus de dix ans, ils se retrouvent et se perdent, toujours au mauvais moment. B le surnomme Whiskey, car elle est accro à lui comme à un alcool dont on ne se défait pas.',
    },
  },
  // The author's own site, ljclaren.com: epic romantasy, book two of The Selvaren.
  'The Incendiary: A passionate and thrilling fantasy romance | LJ Claren | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy'],
  },
}

/** Spellings of one author, the one the libraries use least to the one they use
 *  most. Each is proven by the books: both spellings sign the same work, the
 *  first volume of the Three-Body trilogy and the Old Boy manga. */
export const AUTHOR_SPELLINGS: Record<string, string> = {
  'Cixin Liu': 'Liu Cixin',
  'Tsuchiya Garon': 'Garon Tsuchiya',
  'Minegishi Nobuaki': 'Nobuaki Minegishi',
}

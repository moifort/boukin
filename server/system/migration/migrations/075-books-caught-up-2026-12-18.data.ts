/** Facts gathered on 2026-12-18 by the nightly data catch-up for the books
 *  added since the last catch-up, keyed by work as the records hold them:
 *  title, authors, edition language and format. Public bibliographic facts
 *  only — no reader, no record id. The synopsis is written in our own words
 *  from publisher and review pages read that night. A Kindle ebook whose print
 *  editions disagree on length takes no ISBN, page count or publisher. Read by
 *  migration 75 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Under the Iron Sky | A.T. Emerald | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Post-Apocalyptic Fantasy'],
    year: 2026,
    synopsis: {
      en: "Thick clouds have choked out the light of the suns, and the Dar'rak, an enemy long thought buried, have returned to claim the surface world. Soraya, a warrior set on protecting what is left of her people, is captured behind enemy lines by a masked soldier, and captor and captive slowly turn from enemies into something else.",
      fr: "D'épais nuages étouffent la lumière des soleils, et les Dar'rak, un ennemi qu'on croyait enfoui, reviennent conquérir la surface. Soraya, guerrière résolue à protéger ce qui reste de son peuple, est capturée derrière les lignes ennemies par un soldat masqué, et de geôlier à captive naît peu à peu autre chose que la haine.",
    },
    synopsisSource: 'web',
  },
}

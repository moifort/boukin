/** Facts gathered on 2026-12-22 by the data catch-up pass, keyed by work as
 *  the records hold them: title, authors, edition language and format. Public
 *  bibliographic facts only — no reader, no record id. The synopsis is written
 *  in our own words from a cited review read that day. Both works are Kindle
 *  ebooks with no established print edition, so no ISBN, page count or
 *  publisher. Read by migration 84 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'One Small Echo | Jane Washington | en | book': {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Dark Fantasy', 'Enemies to Lovers'],
    year: 2026,
  },
  "The Washwoman at the River's End | Megan Shade | en | book": {
    genre: 'fantasy',
    subgenres: ['Romantasy', 'Gothic Fantasy', 'Mythological Fantasy'],
    year: 2026,
    synopsis: {
      en: 'Drawing on Scottish and Gaelic folklore, the novel follows Bea, an immortal the Fates have bound to the River’s End for a crime in her past, condemned to wash the clothes of the dead and cleanse their souls. When a guard is sent to watch over her, the woman he meets proves to be far from the monster her legend describes.',
      fr: 'Puisant dans le folklore écossais et gaélique, le roman suit Bea, une immortelle que les Parques ont enchaînée au bout de la rivière pour un crime passé, condamnée à laver les vêtements des morts et à purifier leurs âmes. Quand un garde est envoyé pour la surveiller, la femme qu’il découvre se révèle bien loin du monstre que décrit sa légende.',
    },
    synopsisSource: 'web',
  },
}

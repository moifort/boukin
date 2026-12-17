/** Facts gathered on 2026-12-17 by the nightly data catch-up for the books
 *  added since the last catch-up, keyed by work as the records hold them:
 *  title, authors, edition language and format. Public bibliographic facts
 *  only — no reader, no record id. The synopsis is written in our own words
 *  from publisher and review pages read that night. A Kindle ebook whose print
 *  editions disagree on publisher and length takes neither. Read by
 *  migration 73 alone. */

import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

export const BOOK_FACTS: Record<string, BookFacts> = {
  'Bedside Manner | Stephanie Archer | en | book': {
    genre: 'romance',
    subgenres: ['Contemporary Romance', 'Medical Romance'],
    year: 2026,
    synopsis: {
      en: 'Linden Starling, a pediatric resident short on money, takes a job as a high-end escort and is hired by Dr. Grant Cross, a pediatric plastic surgeon whose harsh manner with patients has cost him a coveted fellowship. He keeps her on retainer not for sex but to help mend his reputation, and the arrangement turns into feelings neither of them planned.',
      fr: "Linden Starling, interne en pédiatrie à court d'argent, devient escort de luxe et se retrouve engagée par le Dr Grant Cross, chirurgien plasticien pédiatrique dont la dureté envers les patients lui a coûté une bourse convoitée. Il la paie non pour coucher avec elle mais pour redorer sa réputation, et leur arrangement fait naître des sentiments qu'aucun des deux n'avait prévus.",
    },
    synopsisSource: 'web',
  },
}

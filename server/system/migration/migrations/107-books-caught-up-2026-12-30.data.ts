import type { PublicRating } from '~/domain/public-rating/types'
import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'
import type { CatalogueCorrection } from '~/system/migration/migrations/065-catalogues-corrected.data'
import type { ReportAnswer } from '~/system/migration/migrations/081-primal-hunter-volume-corrected.data'

/** What the data catch-up of 2026-12-30 gathered. Public facts only — no
 *  reader, no record id. Read by migration 107 alone. */

/** Keyed by work as the records hold it: title, authors, edition language and
 *  format. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // ISBN 9781857231465 at schweitzer-online.de and toppingbooks.co.uk.
  'The Player of Games | Iain M. Banks | en | book': { pageCount: 320 },
  // goodreads.com, abbeys.com.au (9781959442189), supersummary.com. The publisher
  // is the author or Hot-Lanta Publishing by the source, so none is written.
  "He's Not My Type | Meghan Quinn | en | book": {
    genre: 'romance',
    subgenres: ['Sports Romance', 'Hockey Romance', 'Romantic Comedy'],
    year: 2023,
    synopsis: {
      en: 'Halsey Holmes plays hockey for the Vancouver Agitators, keeps to himself and still grieves his twin brother. He has quietly loved Blakely for a long time, and she has just come out of a relationship without ever noticing. When the two become roommates, he has to find the words he has held back, and she begins to see him differently.',
      fr: "Halsey Holmes joue au hockey chez les Agitators de Vancouver, parle peu et pleure encore son frère jumeau. Il aime Blakely en silence depuis longtemps, et elle sort tout juste d'une relation sans avoir rien remarqué. Quand ils deviennent colocataires, il doit trouver les mots qu'il retenait, et elle commence à le voir autrement.",
    },
  },
  // wikipedia.org (A Study in Scarlet), supersummary.com, litcharts.com.
  'Une étude en rouge | Arthur Conan Doyle | fr | book': {
    genre: 'crime',
    subgenres: ['Roman Policier'],
    year: 1887,
    synopsis: {
      fr: "Le docteur Watson partage depuis peu un appartement avec Sherlock Holmes quand un homme est retrouvé mort dans une maison vide de Londres. Holmes remonte la piste d'un crime dont l'origine se trouve bien plus loin, en Amérique, chez les Mormons, où le sort de la famille Ferrier a nourri une longue vengeance. C'est la première enquête du duo.",
    },
  },
}

/** From Wikimedia Commons. The Wikipedia article of each names a book the
 *  records hold, and each picture was looked at. */
export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  [
    'Philippe Besson',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/Philippe_Besson_salon_radio_france_2011.jpg/500px-Philippe_Besson_salon_radio_france_2011.jpg',
  ],
  [
    'Christian Bobin',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Christian_Bobin.jpg/500px-Christian_Bobin.jpg',
  ],
  [
    'Yannick Haenel',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Yannick_Haenel_-2013_en_Toscane..jpg/500px-Yannick_Haenel_-2013_en_Toscane..jpg',
  ],
  [
    'Franck Maubert',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Franck_Maubert%2C_%C3%A9crivain.jpg/500px-Franck_Maubert%2C_%C3%A9crivain.jpg',
  ],
  [
    'Thomas Schlesser',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/Thomas-Schlesser.jpg/500px-Thomas-Schlesser.jpg',
  ],
  [
    'Delphine Horvilleur',
    'https://upload.wikimedia.org/wikipedia/commons/b/b0/Delphine_Horvilleur_par_Claude_Truong-Ngoc_mars_2019_%28cropped%29.jpg',
  ],
  [
    "Jun'ichirō Tanizaki",
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/Junichiro_Tanizaki_1913.jpg/500px-Junichiro_Tanizaki_1913.jpg',
  ],
  [
    'Guillaume Gallienne',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Guillaume_Gallienne_C%C3%A9sars_2017.jpg/500px-Guillaume_Gallienne_C%C3%A9sars_2017.jpg',
  ],
  [
    'Sarah Chiche',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Sarah_Chiche_2025.jpg/500px-Sarah_Chiche_2025.jpg',
  ],
  [
    'Bernhard Schlink',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5f/Bernhard_Schlink%2C_2018_%28cropped%29.jpg/500px-Bernhard_Schlink%2C_2018_%28cropped%29.jpg',
  ],
  [
    'Sergueï Jirnov',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Sergey_Zhirnov%2C_1998_%28cropped%29.jpg/500px-Sergey_Zhirnov%2C_1998_%28cropped%29.jpg',
  ],
  [
    'Jean-Paul Belmondo',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Belmondo_1960.jpg/500px-Belmondo_1960.jpg',
  ],
  [
    'Siri Hustvedt',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/Siri-husvedt_litteraturexchange-2019_DSC00115_2.jpg/500px-Siri-husvedt_litteraturexchange-2019_DSC00115_2.jpg',
  ],
  [
    'Dominique Bona',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Dominique_Bona_-_Com%C3%A9die_du_Livre_2010_-_P1390483.jpg/500px-Dominique_Bona_-_Com%C3%A9die_du_Livre_2010_-_P1390483.jpg',
  ],
  [
    'Sophie Chauveau',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Sophie_Chauveau-Livre_sur_la_Place_2015.jpg/500px-Sophie_Chauveau-Livre_sur_la_Place_2015.jpg',
  ],
  [
    'Jean-Baptiste Andrea',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Fnac_Forum_2017_%2837284503615%29.jpg/500px-Fnac_Forum_2017_%2837284503615%29.jpg',
  ],
  [
    'Hisham Matar',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/Hisham_Matar%2C_author%2C_at_the_2024_National_Book_Awards_finalist_reading_2_%28cropped%29.jpg/500px-Hisham_Matar%2C_author%2C_at_the_2024_National_Book_Awards_finalist_reading_2_%28cropped%29.jpg',
  ],
]

/** As `scripts/missing-ratings.ts` found it, keyed as `public-ratings` is. */
export const RATINGS: Record<string, PublicRating> = {
  'jean-ou-le-jour-du-corbeau--alex-alice--fr': { stars: 4.4, count: 29, source: 'amazon' },
}

/** A book filed on the spine of its saga that belongs beside it, keyed by its
 *  public ISBN: moved only while it still sits there without a number. */
export const COMPANIONS: readonly { seriesId: string; isbn13: string }[] = [
  // Gathers the saga's first three novels (livraddict.com, caleb-traskman-integrale).
  { seriesId: 'caleb-traskman--franck-thilliez~fr', isbn13: '9782265157248' },
]

/** Keyed by catalogue document id (`series/{id}`). */
export const CATALOGUE_ADDITIONS: Record<string, CatalogueCorrection> = {
  'caleb-traskman--franck-thilliez~fr': {
    add: [
      {
        kind: 'companion',
        title: 'La Trilogie Caleb Traskman',
        publishedIn: 2023,
        covers: { fr: 'https://m.media-amazon.com/images/P/2265157244.01._SCLZZZZZZZ_.jpg' },
      },
    ],
  },
}

export const REPORT_ANSWERS: ReportAnswer[] = [
  {
    problem: 'other',
    title: 'La Trilogie Caleb Traskman',
    authors: ['Franck Thilliez'],
    status: 'fixed',
    verdict:
      'The volume gathers the first three novels: it is now filed as a companion of the saga, in the record and in the catalogue, no longer as one of its main volumes.',
  },
  {
    problem: 'other',
    title: 'La Voie des rois, volume 1 - Les archives de Roshar, tome 1',
    authors: ['Brandon Sanderson'],
    status: 'fixed',
    verdict:
      'The recording was awaited twice, under its original title and under its translation. A scan, a book page and the awaited list now recognise it under either title.',
  },
]

/** When the night read the reports: a report filed later is not answered. */
export const READ_AT = '2026-12-30T04:10:00Z'

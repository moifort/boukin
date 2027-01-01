import type { PublicRating } from '~/domain/public-rating/types'
import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

/** What the data catch-up of 2027-01-01 gathered. Public facts only — no
 *  reader, no record id. Read by migration 112 alone. */

/** Keyed by work as the records hold it: title, authors, edition language and
 *  format. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // en.wikipedia.org/wiki/The_Hobbit (21 September 1937, children's and high
  // fantasy, plot), bookshop.org (9780547928227, 320 p.; others count 300 and
  // 288). The sources name three publishers for this ISBN: left out.
  'The Hobbit | J.R.R. Tolkien | en | book': {
    genre: 'fantasy',
    subgenres: ['High Fantasy', "Children's Fantasy"],
    year: 1937,
    pageCount: 320,
    synopsis: {
      en: 'Bilbo Baggins is a hobbit who likes his comfort. The wizard Gandalf draws him into the quest of thirteen dwarves who mean to win their treasure back from the dragon Smaug. On the way he meets the creature Gollum and finds a magic ring.',
    },
    synopsisSource: 'web',
  },
  // goodreads.com/work/editions/3204327 (29 July 1954), bookshop.org
  // (9780547928210, 432 p.; goodreads.com counts 407). Publisher disputed, no
  // cited plot: both left out.
  'The Fellowship of the Ring | J.R.R. Tolkien | en | book': {
    genre: 'fantasy',
    subgenres: ['High Fantasy', 'Epic Fantasy'],
    year: 1954,
    pageCount: 432,
  },
  // bookshop.org (9780441013593, Ace Books, 704 p.), penguinrandomhouse.com
  // 352036 (1965, science fiction, plot). The subgenre is migration 56's.
  'Dune | Frank Herbert | en | book': {
    genre: 'science-fiction',
    subgenres: ['Space Opera'],
    year: 1965,
    pageCount: 704,
    publisher: 'Ace Books',
    synopsis: {
      en: "Arrakis is a desert planet with a single treasure: melange, a spice that prolongs life and heightens the mind, and for which people kill. When his noble house is betrayed and his family destroyed, Paul Atreides sets out on the path that will make him Muad'Dib.",
    },
    synopsisSource: 'web',
  },
  // harvard.com (9780553418026, Ballantine Books, 416 p.; a library counts
  // 387), en.wikipedia.org/wiki/The_Martian_(Weir_novel) (self-published in
  // 2011, plot), penguinrandomhouse.com 234102 (Suspense & Thriller).
  'The Martian | Andy Weir | en | book': {
    genre: 'science-fiction',
    subgenres: ['Survival', 'Thriller'],
    year: 2011,
    pageCount: 416,
    publisher: 'Ballantine Books',
    synopsis: {
      en: "A dust storm forces a crew to leave Mars, and astronaut Mark Watney is left behind, alone on the planet. With few supplies, he takes each problem as it comes and starts by growing potatoes in the crew's habitat.",
    },
    synopsisSource: 'web',
  },
  // penguinrandomhouse.com (9780593135204, Ballantine Books, 4 May 2021,
  // 496 p.; a catalogue counts 476). No cited plot: synopsis left out.
  'Project Hail Mary | Andy Weir | en | book': {
    genre: 'science-fiction',
    year: 2021,
    pageCount: 496,
    publisher: 'Ballantine Books',
  },
}

/** From Wikimedia Commons. A public page ties each to the book the records
 *  hold, and each picture was looked at. */
export const AUTHOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  [
    'Albert Camus',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Albert_Camus%2C_gagnant_de_prix_Nobel%2C_portrait_en_buste%2C_pos%C3%A9_au_bureau%2C_faisant_face_%C3%A0_gauche%2C_cigarette_de_tabagisme.jpg/500px-Albert_Camus%2C_gagnant_de_prix_Nobel%2C_portrait_en_buste%2C_pos%C3%A9_au_bureau%2C_faisant_face_%C3%A0_gauche%2C_cigarette_de_tabagisme.jpg',
  ],
  [
    'Christian Jacq',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Christian_Jacq%2C_au_Salon_du_Livre_de_Paris_2013_%288594182587%29.jpg/500px-Christian_Jacq%2C_au_Salon_du_Livre_de_Paris_2013_%288594182587%29.jpg',
  ],
  [
    'François-Henri Désérable',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Fran%C3%A7ois-Henri_D%C3%A9s%C3%A9rable_2019.jpg/500px-Fran%C3%A7ois-Henri_D%C3%A9s%C3%A9rable_2019.jpg',
  ],
  [
    'Bruno Fuligni',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/FIG_2015_-_Bruno_Fuligni_01.jpg/500px-FIG_2015_-_Bruno_Fuligni_01.jpg',
  ],
  [
    'Évelyne Heyer',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Evelyne_Heyer%2C_2025%2C_MNHN.jpg/500px-Evelyne_Heyer%2C_2025%2C_MNHN.jpg',
  ],
  ['Sonia Devillers', 'https://upload.wikimedia.org/wikipedia/commons/b/b4/Sonia_Devillers.jpg'],
]

/** What the books' own pages ask for, keyed as `public-ratings` is. */
export const RATINGS: Record<string, PublicRating> = {
  'too-cold-for-comfort--nisha-j-tuli--en': { stars: 3.8, count: 3787, source: 'goodreads' },
}

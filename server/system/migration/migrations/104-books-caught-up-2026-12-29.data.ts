import type { PublicRating } from '~/domain/public-rating/types'
import type { BookFacts } from '~/system/migration/migrations/056-incomplete-books-completed.data'

/** What the data catch-up of 2026-12-29 gathered. Public facts only — no
 *  reader, no record id. Read by migration 104 alone. */

/** Keyed by work as the records hold it: title, authors, edition language and
 *  format. */
export const BOOK_FACTS: Record<string, BookFacts> = {
  // The edition of ISBN 9780765317384 (biblio.com/9780765317384). Its page count
  // is 256 or 226 by the catalogue, so none is written.
  "Ender's Game | Orson Scott Card | en | book": { publisher: 'Tor Books' },
}

/** Each told apart from a namesake by a credit, and looked at. */
export const NARRATOR_PORTRAITS: readonly (readonly [name: string, portraitUrl: string])[] = [
  // the channel's own emblem; Audible credits the channel's name on Dungeon Crawler Carl
  [
    'The Critical Drinker',
    'https://yt3.googleusercontent.com/ytc/AIdro_mcdQ1EvMqrytyBxYjSksrjjGwU-Xr1Z6jTeCVwwHiDNBs=s900-c-k-c0x00ffffff-no-rj',
  ],
  // their own site, which counts their audiobook narrations
  [
    'Phillip Nathaniel Freeman',
    'https://assets.cdn.filesafe.space/tOLYd1AokYjK6J8puuwU/media/669beb95fe542b736b47bbc6.jpeg',
  ],
]

/** As `scripts/missing-ratings.ts` found them, keyed as `public-ratings` is. */
export const RATINGS: Record<string, PublicRating> = {
  'castle-of-1-000-doors--kenny-gould--en--audio': { stars: 4, count: 89, source: 'audible' },
  'mensonge-suffit--christopher-bouix--fr--audio': { stars: 4.1, count: 119, source: 'goodreads' },
  'gaulois-aux-carolingiens--bruno-dumezil--fr--audio': {
    stars: 4.7,
    count: 272,
    source: 'audible',
  },
  'last-page--katie-holt--en--audio': { stars: 4, count: 11, source: 'audible' },
  'cote-de-chez-swann--marcel-proust--fr--audio': { stars: 4.6, count: 658, source: 'audible' },
  'robe-de-mari-e--pierre-lemaitre--fr': { stars: 3.9, count: 20275, source: 'goodreads' },
  'he-s-not-my-type--meghan-quinn--en': { stars: 4.3, count: 91370, source: 'goodreads' },
  'lumemaker--kate-gliske--en': { stars: 4.4, count: 535, source: 'goodreads' },
  'pz-j-ai-tout-essaye-lvz--isabelle-filliozat--fr': {
    stars: 4.4,
    count: 1537,
    source: 'goodreads',
  },
  'chant-d-anoroer--fabrice-david--fr': { stars: 3.7, count: 149, source: 'goodreads' },
  'myst-ere-de-la-chambre-jaune--gaston-leroux--fr': {
    stars: 3.6,
    count: 15182,
    source: 'goodreads',
  },
  'confession-express--philippe-tome--fr': { stars: 3.8, count: 99, source: 'goodreads' },
  'cryptonomicon-ii-le-reseau-kinakuta--neal-stephenson--fr': {
    stars: 4.1,
    count: 623,
    source: 'goodreads',
  },
  'immortels-une-aventure-de-litrpg--sunrisecv--fr': { stars: 4.7, count: 123, source: 'amazon' },
  'asterix-et-la-transitalique--rene-goscinny--fr': { stars: 4.6, count: 2194, source: 'amazon' },
  'n-e-d-aucune-femme--franck-bouysse--fr': { stars: 4, count: 3067, source: 'goodreads' },
  'c-ur-et-le-sang--oscar-martin--fr': { stars: 4, count: 114, source: 'goodreads' },
  'lieutenant-mandella--marvano--fr': { stars: 4.2, count: 105, source: 'goodreads' },
  'cryptonomicon-iii-golgotha--neal-stephenson--fr': {
    stars: 4.1,
    count: 616,
    source: 'goodreads',
  },
  'episode-ii--laurent-hopman--fr': { stars: 4.5, count: 831, source: 'goodreads' },
  'tabac-tresnieck--robert-seethaler--fr': { stars: 3.8, count: 24557, source: 'goodreads' },
  'maison-assassin-ee--pierre-magnan--fr': { stars: 3.4, count: 367, source: 'goodreads' },
}

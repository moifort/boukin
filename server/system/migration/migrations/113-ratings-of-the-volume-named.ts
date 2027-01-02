import { ratingKeyOf } from '~/domain/public-rating/business-rules'
import type { PublicRating, RatedBook } from '~/domain/public-rating/types'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-113')

/** The volumes production rated as another of their saga, or as the whole work,
 *  keyed as `public-ratings` is: how many readers the wrong rating counts, and
 *  the volume's own, as the corrected search found it on 2027-01-02. */
const VOLUMES: Record<string, { wrongCount: number; rating: PublicRating }> = {
  'divine-comedie-l-enfer--dante-alighieri--fr': {
    wrongCount: 182_546,
    rating: { stars: 4.1, count: 417, source: 'amazon' },
  },
  'peur-du-sage-premiere-partie--patrick-rothfuss--fr': {
    wrongCount: 647_108,
    rating: { stars: 4.5, count: 7_580, source: 'goodreads' },
  },
  'romans-durs-volume-7-1947-1949--georges-simenon--fr': {
    wrongCount: 156,
    rating: { stars: 4.6, count: 35, source: 'amazon' },
  },
  'romans-durs-volume-8-1949-1952--georges-simenon--fr': {
    wrongCount: 156,
    rating: { stars: 4.5, count: 33, source: 'amazon' },
  },
  'sherlock-holmes-resurrection-de-sherlock-holmes--conan-doyle--fr': {
    wrongCount: 518_961,
    rating: { stars: 4.3, count: 73_724, source: 'goodreads' },
  },
}

type StoredBook = {
  title?: string
  authors?: string[]
  language?: string
  format?: string
  publicRating?: { count?: number }
}

/** Gives five volumes their own public rating: a title that opens on its saga's
 *  name was rated as the saga's most rated volume, and a rating is kept for
 *  good, on the shared lookup and on the books. Only the very rating found wrong
 *  is replaced, so a second run writes nothing. Nothing billed. */
export const ratingsOfTheVolumeNamed: Migration = {
  version: MigrationVersion(113),
  name: MigrationName('ratings-of-the-volume-named'),
  migrate: async ({ db }) => {
    const batch = db.batch()
    let transformed = 0
    for (const [key, { wrongCount, rating }] of Object.entries(VOLUMES)) {
      const lookup = await db.collection('public-ratings').doc(key).get()
      const kept = lookup.data() as { rating?: { count?: number } } | undefined
      if (kept?.rating?.count !== wrongCount) continue
      batch.update(lookup.ref, { rating })
      transformed += 1
    }
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (typeof book.title !== 'string' || !book.publicRating) continue
      const volume =
        VOLUMES[
          ratingKeyOf({
            title: book.title,
            author: book.authors?.[0],
            language: book.language ?? 'fr',
            audio: book.format === 'audiobook',
          } as RatedBook)
        ]
      if (!volume || book.publicRating.count !== volume.wrongCount) continue
      batch.update(doc.ref, { publicRating: volume.rating })
      transformed += 1
    }
    if (transformed > 0) await batch.commit()
    logger.info('volumes given their own rating', { transformed })
    return { ok: true, transformed }
  },
}

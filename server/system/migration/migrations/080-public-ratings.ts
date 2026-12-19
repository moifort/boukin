import { ratingKeyOf } from '~/domain/public-rating/business-rules'
import type { PublicRating, RatedBook } from '~/domain/public-rating/types'
import { createLogger } from '~/system/logger'
import {
  AMAZON_RATINGS,
  AUDIBLE_RATINGS,
  LOOKED_UP_AT,
  ratedKeyOf,
} from '~/system/migration/migrations/080-public-ratings.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-080')

const BATCH_SIZE = 400

type StoredBook = {
  title?: string
  authors?: string[]
  language?: string
  audibleAsin?: string
  publicRating?: unknown
}

const isRating = (rating: PublicRating | null | undefined): rating is PublicRating =>
  !!rating &&
  Number.isFinite(rating.stars) &&
  rating.stars > 0 &&
  rating.stars <= 5 &&
  Number.isInteger(rating.count) &&
  rating.count > 0

/** What readers make of a book, as collected for it: Audible's rating for a
 *  recording an Audible import brought, Amazon's most rated edition for any
 *  other. */
export const collectedRatingOf = (book: StoredBook): PublicRating | undefined => {
  if (typeof book.title !== 'string') return undefined
  const audible = book.audibleAsin ? AUDIBLE_RATINGS[book.audibleAsin] : undefined
  if (isRating(audible)) return audible
  const amazon = AMAZON_RATINGS[ratedKeyOf(book.title, book.authors?.[0], book.language ?? 'fr')]
  return isRating(amazon) ? amazon : undefined
}

/** Gives every book of production the public rating collected for it on
 *  2026-12-19 from a Mac session — Audible's catalogue by ASIN, Amazon's
 *  search by title, first author and language — and seeds the shared
 *  `public-ratings` lookups with every Amazon answer, a book Amazon does not
 *  rate included, so no page asks the store again. A book that already holds
 *  a rating, and a lookup already kept, are left as they are. No model call,
 *  nothing billed. */
export const publicRatings: Migration = {
  version: MigrationVersion(80),
  name: MigrationName('public-ratings'),
  migrate: async ({ db }) => {
    const writes: {
      ref: FirebaseFirestore.DocumentReference
      data: Record<string, unknown>
    }[] = []
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (book.publicRating) continue
      const rating = collectedRatingOf(book)
      if (rating) writes.push({ ref: doc.ref, data: { publicRating: rating } })
    }

    const kept = new Set((await db.collection('public-ratings').get()).docs.map((doc) => doc.id))
    const lookups: {
      ref: FirebaseFirestore.DocumentReference
      data: Record<string, unknown>
    }[] = []
    for (const [rated, rating] of Object.entries(AMAZON_RATINGS)) {
      const [title = '', author = '', language = 'fr'] = rated.split(' | ')
      const key = ratingKeyOf({
        title,
        author: author || undefined,
        language,
      } as RatedBook)
      if (kept.has(key)) continue
      kept.add(key)
      lookups.push({
        ref: db.collection('public-ratings').doc(key),
        data: {
          key,
          lookedUpAt: new Date(LOOKED_UP_AT),
          ...(isRating(rating) ? { rating } : {}),
        },
      })
    }

    for (let start = 0; start < writes.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const { ref, data } of writes.slice(start, start + BATCH_SIZE)) batch.update(ref, data)
      await batch.commit()
    }
    for (let start = 0; start < lookups.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const { ref, data } of lookups.slice(start, start + BATCH_SIZE)) batch.set(ref, data)
      await batch.commit()
    }
    logger.info('public ratings filled in', {
      books: writes.length,
      lookups: lookups.length,
    })
    return { ok: true, transformed: writes.length }
  },
}

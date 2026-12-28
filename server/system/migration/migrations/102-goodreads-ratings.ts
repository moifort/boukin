import { FieldValue } from 'firebase-admin/firestore'
import { ratingKeyOf } from '~/domain/public-rating/business-rules'
import type { RatedBook } from '~/domain/public-rating/types'
import { createLogger } from '~/system/logger'
import { GOODREADS_RATINGS } from '~/system/migration/migrations/102-goodreads-ratings.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-102')

const BATCH_SIZE = 400

type StoredRating = { stars?: number; count?: number }

type StoredBook = {
  title?: string
  authors?: string[]
  language?: string
  format?: string
  publicRating?: StoredRating
}

type Write = (batch: FirebaseFirestore.WriteBatch) => void

/** What becomes of a rating kept: replaced by the one Goodreads gave, left as
 *  it is, or forgotten — a book met since the collection, rated by Amazon, that
 *  the next page to show it looks up again. */
const outcomeOf = (key: string, kept: StoredRating | undefined) => {
  const found = GOODREADS_RATINGS[key]
  if (found === undefined) return kept ? 'forgotten' : 'left'
  if (!found || (kept?.stars === found.stars && kept?.count === found.count)) return 'left'
  return found
}

/** Moves the public ratings from Amazon's readers to Goodreads': a third
 *  of a star apart on average, and a rating is looked up once for good, so the two
 *  scales would have stood side by side. Both the shared `public-ratings`
 *  lookups and the ratings written on the books are replaced; Amazon's stays
 *  where Goodreads rates no such book. Recordings keep Audible's. A second run
 *  writes nothing. No model call, nothing billed. */
export const goodreadsRatings: Migration = {
  version: MigrationVersion(102),
  name: MigrationName('goodreads-ratings'),
  migrate: async ({ db }) => {
    const writes: Write[] = []
    for (const { id, ref, ...doc } of await lookupsOf(db)) {
      if (id.endsWith('--audio')) continue
      // Met since the collection: asked again, rated or not.
      const outcome = id in GOODREADS_RATINGS ? outcomeOf(id, doc.rating) : 'forgotten'
      if (outcome === 'left') continue
      writes.push((batch) =>
        outcome === 'forgotten'
          ? batch.delete(ref)
          : batch.update(ref, { rating: outcome, unreachable: FieldValue.delete() }),
      )
    }
    const lookups = writes.length

    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (typeof book.title !== 'string' || book.format === 'audiobook') continue
      const key = ratingKeyOf({
        title: book.title,
        author: book.authors?.[0],
        language: book.language ?? 'fr',
      } as RatedBook)
      const outcome = outcomeOf(key, book.publicRating)
      if (outcome === 'left') continue
      writes.push((batch) =>
        batch.update(doc.ref, {
          publicRating: outcome === 'forgotten' ? FieldValue.delete() : outcome,
        }),
      )
    }

    for (let start = 0; start < writes.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const write of writes.slice(start, start + BATCH_SIZE)) write(batch)
      await batch.commit()
    }
    logger.info('public ratings moved to Goodreads', { lookups, books: writes.length - lookups })
    return { ok: true, transformed: writes.length }
  },
}

const lookupsOf = async (db: FirebaseFirestore.Firestore) =>
  (await db.collection('public-ratings').get()).docs.map((doc) => ({
    id: doc.id,
    ref: doc.ref,
    rating: (doc.data() as { rating?: StoredRating }).rating,
  }))

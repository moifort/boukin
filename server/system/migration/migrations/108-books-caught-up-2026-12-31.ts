import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import {
  completionOf,
  type StoredBook,
} from '~/system/migration/migrations/056-incomplete-books-completed'
import { factsKeyOf } from '~/system/migration/migrations/056-incomplete-books-completed.data'
import { writeFacesFoundByHand } from '~/system/migration/migrations/070-portraits-found-by-hand'
import {
  AUTHOR_PORTRAITS,
  BOOK_FACTS,
  RATINGS,
} from '~/system/migration/migrations/108-books-caught-up-2026-12-31.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import { writeRatingsFound } from '~/system/migration/ratings-found'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-108')

/** Firestore takes at most 500 writes in one batch. */
const BATCH_SIZE = 400

/** The data catch-up of 2026-12-31, from the reviewed facts of its data module,
 *  keyed by work and name, never by reader or record: missing bibliographic
 *  fields, authors' faces and public ratings, written only where there is none.
 *  A second run writes nothing. No model call, nothing billed. */
export const booksCaughtUpOnDecember31: Migration = {
  version: MigrationVersion(108),
  name: MigrationName('books-caught-up-2026-12-31'),
  migrate: async ({ db }) => {
    const languages = new Map(
      (await db.collection('users').get()).docs.map((doc) => [
        doc.ref.id,
        String((doc.data() as { language?: string }).language ?? 'fr'),
      ]),
    )
    const writes: { ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }[] = []
    const touched = new Set<string>()
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (typeof book.title !== 'string') continue
      const facts =
        BOOK_FACTS[factsKeyOf(book.title, book.authors ?? [], book.language, book.format)]
      if (!facts) continue
      const data = completionOf(book, facts, languages.get(String(book.userId)) ?? 'fr')
      if (Object.keys(data).length === 0) continue
      writes.push({ ref: doc.ref, data })
      if (book.userId) touched.add(book.userId)
      // One line per book, so a wrong value can be found and undone: the
      // values themselves are the data module's, keyed by work.
      logger.info('book completed', { bookId: doc.ref.id, fields: Object.keys(data) })
    }
    for (let start = 0; start < writes.length; start += BATCH_SIZE) {
      const batch = db.batch()
      for (const { ref, data } of writes.slice(start, start + BATCH_SIZE)) batch.update(ref, data)
      await batch.commit()
    }
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    const faces = await writeFacesFoundByHand([], AUTHOR_PORTRAITS)
    const ratings = await writeRatingsFound(db, RATINGS)
    logger.info('faces and ratings written', { faces, ratings })
    return { ok: true, transformed: writes.length + faces + ratings }
  },
}

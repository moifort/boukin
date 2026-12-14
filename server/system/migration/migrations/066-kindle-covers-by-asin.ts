import { AnalyticsCommand } from '~/domain/analytics/command'
import { CoverUrl } from '~/domain/book/primitives'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import { KINDLE_COVERS } from '~/system/migration/migrations/066-kindle-covers-by-asin.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-066')

type StoredBook = Record<string, unknown> & {
  userId?: string
  kindleAsin?: string
  publishedCoverUrl?: string
  kindleCoverUrl?: string
  coverPath?: string
  chosenCover?: unknown
}

const drawsACover = (book: StoredBook) =>
  Boolean(book.chosenCover || book.kindleCoverUrl || book.coverPath || book.publishedCoverUrl)

/** Gives thirty old Kindle imports the cover Amazon shows for their ASIN. Their
 *  editions have no ISBN, and the cover search asked by ISBN alone, so they drew
 *  the placeholder for good; the search now asks by ASIN as well. Written as
 *  the Kindle cover, drawn first, as the sync writes it. A book that meanwhile
 *  draws a cover is left as it is. Each touched reader's dashboard is marked
 *  stale. No model call, nothing billed. */
export const kindleCoversByAsin: Migration = {
  version: MigrationVersion(66),
  name: MigrationName('kindle-covers-by-asin'),
  migrate: async ({ db }) => {
    const writes: { ref: FirebaseFirestore.DocumentReference; kindleCoverUrl: string }[] = []
    const touched = new Set<string>()
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (!book.kindleAsin || drawsACover(book)) continue
      const found = KINDLE_COVERS[book.kindleAsin]
      if (!found) continue
      writes.push({ ref: doc.ref, kindleCoverUrl: CoverUrl(found) })
      if (book.userId) touched.add(book.userId)
      logger.info('Kindle cover filled in', { bookId: doc.ref.id })
    }
    const batch = db.batch()
    for (const { ref, kindleCoverUrl } of writes) batch.update(ref, { kindleCoverUrl })
    if (writes.length > 0) await batch.commit()
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed: writes.length }
  },
}

import { AnalyticsCommand } from '~/domain/analytics/command'
import { CoverUrl } from '~/domain/book/primitives'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import { editionKeyOf } from '~/system/migration/migrations/062-covers-found-on-amazon.data'
import { FOUND_COVERS } from '~/system/migration/migrations/067-covers-found-by-hand.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-067')

type StoredBook = Record<string, unknown> & {
  userId?: string
  title?: string
  authors?: string[]
  language?: string
  format?: string
  publishedCoverUrl?: string
  kindleCoverUrl?: string
  coverPath?: string
  chosenCover?: unknown
}

const drawsACover = (book: StoredBook) =>
  Boolean(book.chosenCover || book.kindleCoverUrl || book.coverPath || book.publishedCoverUrl)

/** Gives thirteen books the cover found for them by hand on 2026-12-14 and
 *  validated by the user: twelve Serbian books of a photographed shelf, from
 *  Vulkan's catalogue, and a French Dune. Written as the published cover; a
 *  book that meanwhile draws a cover is left as it is. Each touched reader's
 *  dashboard is marked stale. No model call, nothing billed. */
export const coversFoundByHand: Migration = {
  version: MigrationVersion(67),
  name: MigrationName('covers-found-by-hand'),
  migrate: async ({ db }) => {
    const writes: { ref: FirebaseFirestore.DocumentReference; publishedCoverUrl: string }[] = []
    const touched = new Set<string>()
    for (const doc of (await db.collection('books').get()).docs) {
      const book = doc.data() as StoredBook
      if (typeof book.title !== 'string' || drawsACover(book)) continue
      const found =
        FOUND_COVERS[editionKeyOf(book.title, book.authors ?? [], book.language, book.format)]
      if (!found) continue
      writes.push({ ref: doc.ref, publishedCoverUrl: CoverUrl(found) })
      if (book.userId) touched.add(book.userId)
      logger.info('cover found by hand filled in', { bookId: doc.ref.id })
    }
    const batch = db.batch()
    for (const { ref, publishedCoverUrl } of writes) batch.update(ref, { publishedCoverUrl })
    if (writes.length > 0) await batch.commit()
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed: writes.length }
  },
}

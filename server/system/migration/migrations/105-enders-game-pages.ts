import { AnalyticsCommand } from '~/domain/analytics/command'
import type { UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'
import {
  completionOf,
  type StoredBook,
} from '~/system/migration/migrations/056-incomplete-books-completed'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-105')

/** The Tor Books edition of Ender's Game. The catalogues give it 256 or 226
 *  pages: a gap that small is no reason to leave the count empty. */
const ISBN13 = '9780765317384'
const PAGE_COUNT = 256

/** Gives that edition the page count migration 104 left out. Only an empty
 *  count is written, so a second run writes nothing. No model call, nothing
 *  billed. */
export const endersGamePages: Migration = {
  version: MigrationVersion(105),
  name: MigrationName('enders-game-pages'),
  migrate: async ({ db }) => {
    let transformed = 0
    for (const doc of (await db.collection('books').where('isbn13', '==', ISBN13).get()).docs) {
      const book = doc.data() as StoredBook
      const data = completionOf(book, { pageCount: PAGE_COUNT }, 'en')
      if (Object.keys(data).length === 0) continue
      await doc.ref.update(data)
      if (book.userId) await AnalyticsCommand.markStale(book.userId as UserId)
      logger.info('book completed', { bookId: doc.ref.id, fields: Object.keys(data) })
      transformed += 1
    }
    return { ok: true, transformed }
  },
}

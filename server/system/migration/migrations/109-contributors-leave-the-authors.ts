import { AnalyticsCommand } from '~/domain/analytics/command'
import { DiscoveryCommand } from '~/domain/discovery/command'
import { authorsAmongCredits, isContributorCredit } from '~/domain/shared/author-credit'
import type { UserId } from '~/domain/shared/types'
import { bumpLibraryVersions } from '~/system/library-version'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration')

const sameNames = (left: readonly unknown[], right: readonly unknown[]) =>
  left.length === right.length && left.every((name, index) => name === right[index])

/** Takes out of the books' authors the contributors a store credited among
 *  them with their role in the name, "Walter Isaacson - introduction" or
 *  "Danusia Stok - translator": each showed as an author of their own beside
 *  the real one. The credit is dropped when an author remains, and kept
 *  without its role when it is the only one (`authorsAmongCredits`, the rule
 *  the imports now follow). Compare-and-set: a book whose authors changed since
 *  the read is left as the reader made it. A saga's key stays as it was: it is
 *  an id, and the books filed under it stay together. A second run writes
 *  nothing. Free: no call. */
export const contributorsLeaveTheAuthors: Migration = {
  version: MigrationVersion(109),
  name: MigrationName('contributors-leave-the-authors'),
  migrate: async ({ db }) => {
    const touched = new Set<string>()
    let transformed = 0
    for (const doc of (await db.collection('books').select('authors', 'userId').get()).docs) {
      const { authors, userId } = doc.data() as { authors?: unknown; userId?: string }
      if (!Array.isArray(authors) || !authors.every((name) => typeof name === 'string')) continue
      if (!authors.some(isContributorCredit)) continue
      const cleaned = authorsAmongCredits(authors)
      if (cleaned.length === 0 || sameNames(cleaned, authors)) continue
      const written = await db.runTransaction(async (tx) => {
        const current = (await tx.get(doc.ref)).data()?.authors
        if (!Array.isArray(current) || !sameNames(current, authors)) return false
        tx.update(doc.ref, { authors: cleaned })
        return true
      })
      if (!written) continue
      transformed++
      if (userId) touched.add(userId)
      logger.info('book authors cleaned', { bookId: doc.ref.id, before: authors, after: cleaned })
    }
    await bumpLibraryVersions(db, touched)
    for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
    if (touched.size > 0) await DiscoveryCommand.recordLibraryChange([...touched] as UserId[])
    logger.info('contributors left the authors', { books: transformed, readers: touched.size })
    return { ok: true, transformed }
  },
}

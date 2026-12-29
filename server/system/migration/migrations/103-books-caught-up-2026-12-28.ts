import { AnalyticsCommand } from '~/domain/analytics/command'
import { DiscoveryCommand } from '~/domain/discovery/command'
import type { UserId } from '~/domain/shared/types'
import { bumpLibraryVersions } from '~/system/library-version'
import { createLogger } from '~/system/logger'
import {
  completionOf,
  type StoredBook,
} from '~/system/migration/migrations/056-incomplete-books-completed'
import { factsKeyOf } from '~/system/migration/migrations/056-incomplete-books-completed.data'
import {
  AUTHOR_SPELLINGS,
  BOOK_FACTS,
} from '~/system/migration/migrations/103-books-caught-up-2026-12-28.data'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration-103')

/** Firestore takes at most 500 writes in one batch. */
const BATCH_SIZE = 400

const sameNames = (left: readonly unknown[], right: readonly unknown[]) =>
  left.length === right.length && left.every((name, index) => name === right[index])

const respelled = (authors: readonly string[]) => [
  ...new Set(
    authors.map((name) => (Object.hasOwn(AUTHOR_SPELLINGS, name) ? AUTHOR_SPELLINGS[name] : name)),
  ),
]

/** The data catch-up of 2026-12-28, from the reviewed facts of its data module,
 *  keyed by work and by spelling, never by reader or record.
 *
 *  Missing bibliographic fields are filled through migration 56's
 *  `completionOf`, which writes empty fields only. An author shelved under two
 *  spellings takes the one the libraries use most, compare-and-set on the whole
 *  `authors` array: a book whose authors changed since the read is left as the
 *  reader made it. A saga's key stays as it was: it is an id. A second run
 *  writes nothing. No model call, nothing billed. */
export const booksCaughtUpOnDecember28: Migration = {
  version: MigrationVersion(103),
  name: MigrationName('books-caught-up-2026-12-28'),
  migrate: async ({ db }) => {
    const languages = new Map(
      (await db.collection('users').get()).docs.map((doc) => [
        doc.ref.id,
        String((doc.data() as { language?: string }).language ?? 'fr'),
      ]),
    )
    const writes: { ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }[] = []
    const touched = new Set<string>()
    const { docs } = await db.collection('books').get()
    for (const doc of docs) {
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

    const renamed = new Set<string>()
    let cleaned = 0
    for (const doc of docs) {
      const { authors, userId } = doc.data() as { authors?: unknown; userId?: string }
      if (!Array.isArray(authors) || !authors.every((name) => typeof name === 'string')) continue
      const after = respelled(authors)
      if (sameNames(after, authors)) continue
      const written = await db.runTransaction(async (tx) => {
        const current = (await tx.get(doc.ref)).data()?.authors
        if (!Array.isArray(current) || !sameNames(current, authors)) return false
        tx.update(doc.ref, { authors: after })
        return true
      })
      if (!written) continue
      cleaned++
      if (userId) renamed.add(userId)
      logger.info('book authors cleaned', { bookId: doc.ref.id, before: authors, after })
    }
    await bumpLibraryVersions(db, renamed)
    if (renamed.size > 0) await DiscoveryCommand.recordLibraryChange([...renamed] as UserId[])

    for (const userId of new Set([...touched, ...renamed]))
      await AnalyticsCommand.markStale(userId as UserId)
    return { ok: true, transformed: writes.length + cleaned }
  },
}

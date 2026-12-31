import { FieldValue } from 'firebase-admin/firestore'
import { AnalyticsCommand } from '~/domain/analytics/command'
import { DiscoveryCommand } from '~/domain/discovery/command'
import type { UserId } from '~/domain/shared/types'
import { bumpLibraryVersions } from '~/system/library-version'
import { createLogger } from '~/system/logger'
import { MigrationName, MigrationVersion } from '~/system/migration/primitives'
import type { Migration } from '~/system/migration/types'

const logger = createLogger('migration')

/** Under five minutes heard is a title opened by curiosity, as the Audible
 *  import now reads it. */
const STARTED_AFTER_MINUTES = 5

type RawBook = {
  userId?: string
  status?: string
  addedAt?: unknown
  startedAt?: unknown
  statusChangedAt?: unknown
  finishedAt?: unknown
  listenedAt?: unknown
  listenedMinutes?: number
}

const timeOf = (value: unknown): number | undefined => {
  if (value instanceof Date) return value.getTime()
  const stamp = value as { toDate?: () => Date } | undefined | null
  return typeof stamp?.toDate === 'function' ? stamp.toDate().getTime() : undefined
}

/** A recording the import filed as under way for a sample heard before it was
 *  bought: a few minutes at most, all of them before the day it was added, and
 *  the start and status dates the import stamped, which the reader never moved. */
const startedByItsSample = (book: RawBook): boolean => {
  const added = timeOf(book.addedAt)
  const heard = timeOf(book.listenedAt)
  return (
    book.status === 'reading' &&
    added !== undefined &&
    heard !== undefined &&
    heard < added &&
    (book.listenedMinutes ?? 0) < STARTED_AFTER_MINUTES &&
    timeOf(book.startedAt) === added &&
    timeOf(book.statusChangedAt) === added &&
    timeOf(book.finishedAt) === undefined
  )
}

/** Puts back on the pile, on the day they were bought, the recordings a sample
 *  heard before the purchase had filed as under way, months back among the
 *  shelves. Checked again inside the transaction, so a book opened since the
 *  read stays as the reader made it. A second run writes nothing. Free: no
 *  call. */
export const samplesStartNoBook: Migration = {
  version: MigrationVersion(111),
  name: MigrationName('samples-start-no-book'),
  migrate: async ({ db }) => {
    const touched = new Set<string>()
    let transformed = 0
    try {
      const underWay = await db.collection('books').where('status', '==', 'reading').get()
      for (const doc of underWay.docs) {
        if (!startedByItsSample(doc.data())) continue
        const written = await db.runTransaction(async (tx) => {
          const current = (await tx.get(doc.ref)).data()
          if (!current || !startedByItsSample(current)) return false
          tx.update(doc.ref, {
            status: 'to-read',
            startedAt: FieldValue.delete(),
            listeningRank: FieldValue.delete(),
            shelvedAt: current.addedAt,
          })
          return true
        })
        if (!written) continue
        transformed++
        const { userId } = doc.data() as RawBook
        if (userId) touched.add(userId)
      }
    } finally {
      // Even cut short: a rerun no longer finds the books already written.
      await bumpLibraryVersions(db, touched)
      for (const userId of touched) await AnalyticsCommand.markStale(userId as UserId)
      if (touched.size > 0) await DiscoveryCommand.recordLibraryChange([...touched] as UserId[])
    }
    logger.info('samples start no book', { books: transformed, readers: touched.size })
    return { ok: true, transformed }
  },
}

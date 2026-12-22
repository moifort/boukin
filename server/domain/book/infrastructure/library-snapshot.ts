import { createHash } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { ShelfBook } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  isUserDocInRequestCache,
  isWritingLibraryVersion,
  readUserDoc,
} from '~/system/library-version'
import { createLogger } from '~/system/logger'

const logger = createLogger('book')

// The reader's shelf in one document, for an instance that does not hold it in
// memory yet: a server that scales to zero opens most often on a cold cache,
// where scanning and decoding five hundred book documents took the home close
// to a second. One document read and one JSON parse take its place.
//
// Never a source of truth. It is written after a scan, under the
// `users/{userId}.libraryVersion` read before that scan, and read back only while
// the reader's record still carries that very version: any write to a book, on
// any instance or from a migration, stamps another one and the shelf is scanned
// again. The record names the version the snapshot holds
// (`librarySnapshotVersion`), so a reader without one, or whose library moved
// since, pays no read to find out.

/** Under this many books a scan costs about what the snapshot would. */
export const SNAPSHOT_FROM_BOOKS = 50

/** A larger snapshot is not kept: Firestore takes 1 MiB a document. */
const MAX_STORED_ROWS = 900_000

type StoredSnapshot = { userId: UserId; version: string; fields: string; rows: string }

const snapshots = () => db().collection('library-snapshots')
const readers = () => db().collection('users')

const DATE = '$date'

/** Dates under a key of their own rather than as text: a note a reader wrote
 *  as an instant stays the text it is. */
const encodedRows = (books: readonly ShelfBook[]): string =>
  gzipSync(
    JSON.stringify(books, function (this: Record<string, unknown>, key, value) {
      const raw = this[key]
      return raw instanceof Date ? { [DATE]: raw.getTime() } : value
    }),
  ).toString('base64')

const decodedRows = (rows: string): ShelfBook[] =>
  JSON.parse(gunzipSync(Buffer.from(rows, 'base64')).toString('utf8'), (_key, value) =>
    value !== null && typeof value === 'object' && typeof value[DATE] === 'number'
      ? new Date(value[DATE])
      : value,
  )

/** What names the fields a snapshot was made with: one made by a build that
 *  did not know a field is not read by the build that added it. */
export const fieldsMark = (fields: readonly string[]): string =>
  createHash('sha256').update(fields.join()).digest('hex').slice(0, 12)

/** The reader's shelf as it stood at `version`, or undefined when no snapshot
 *  holds it. Asked only of a reader's record this request already holds. */
export const findLibrarySnapshot = async (
  userId: UserId,
  version: string | undefined,
  fields: string,
): Promise<ShelfBook[] | undefined> => {
  if (version === undefined || !isUserDocInRequestCache(userId)) return undefined
  if ((await readUserDoc(userId))?.librarySnapshotVersion !== version) return undefined
  const kept = (await snapshots().doc(userId).get()).data() as StoredSnapshot | undefined
  if (kept?.version !== version || kept.fields !== fields) return undefined
  try {
    return decodedRows(kept.rows)
  } catch (error) {
    logger.warn('library snapshot not readable', { error, userId })
    return undefined
  }
}

/** Keeps the shelf just scanned at `version`. The snapshot and its mention on
 *  the reader's record land together, and an `update` fails on a record that
 *  is gone: a deleted account never comes back through its snapshot. */
export const saveLibrarySnapshot = async (
  userId: UserId,
  version: string | undefined,
  fields: string,
  books: readonly ShelfBook[],
): Promise<void> => {
  if (version === undefined || isWritingLibraryVersion(version)) return
  if (books.length < SNAPSHOT_FROM_BOOKS) return
  try {
    const rows = encodedRows(books)
    if (rows.length > MAX_STORED_ROWS) {
      logger.info('library too large for a snapshot', { userId, books: books.length })
      return
    }
    const batch = db().batch()
    batch.update(readers().doc(userId), { librarySnapshotVersion: version })
    batch.set(snapshots().doc(userId), { userId, version, fields, rows } satisfies StoredSnapshot)
    await batch.commit()
  } catch (error) {
    // Best effort: the next cold opening scans the library, as before.
    logger.info('library snapshot not kept', { error, userId })
  }
}

export const removeLibrarySnapshot = async (userId: UserId): Promise<void> => {
  await snapshots().doc(userId).delete()
}

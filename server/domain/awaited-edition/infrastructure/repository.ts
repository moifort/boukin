import { chunk } from 'lodash-es'
import {
  awaitedWriteEpochOf,
  findAwaitedSnapshot,
  lastWrittenAwaitedVersionOf,
  peekCachedAwaited,
  readCachedAwaited,
  recordLocalAwaitedWrite,
  removeAwaitedSnapshot,
  saveAwaitedSnapshot,
  storeCachedAwaited,
} from '~/domain/awaited-edition/infrastructure/awaited-cache'
import type {
  AwaitedEdition,
  AwaitedEditionId,
  EditionPassState,
} from '~/domain/awaited-edition/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  enlistAwaitedVersionStamp,
  evictUserDocCache,
  isUserDocInRequestCache,
  newLibraryVersion,
  readAwaitedVersion,
  stampAwaitedVersionInTransaction,
} from '~/system/library-version'
import { evictFromRequestCache, isInRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  deleteAllOwnedBy,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// Private: one document per reader, book and format, naming its reader.
const awaitedEditions = () =>
  db().collection('awaited-editions').withConverter(genericDataConverter<AwaitedEdition>())

const allCacheKey = (userId: UserId) => `awaited-editions:all:${userId}`
const oneCacheKey = (id: AwaitedEditionId) => `awaited-editions:one:${id}`

/** One awaited edition of the reader by its document id, without scanning the
 *  reader's whole list. Reuses the per-request list cache when already read. */
export const findById = async (
  userId: UserId,
  id: AwaitedEditionId,
): Promise<AwaitedEdition | undefined> => {
  if (isInRequestCache(allCacheKey(userId))) {
    return (await findAllByUser(userId)).find((edition) => edition.id === id)
  }
  const stored = await memoizedPerRequest(oneCacheKey(id), async () =>
    (await awaitedEditions().doc(id).get()).data(),
  )
  return stored?.userId === userId ? stored : undefined
}

// The Découvrir strip and a book's page read the same list in one request, and
// Découvrir's other sections, sent alongside, read it too. Across requests,
// serves from the warm in-memory cache when `users/{userId}.awaitedVersion`
// matches (0 Firestore reads), else from `awaited-snapshots/{userId}` (1 read),
// falling back to scanning `awaited-editions`.
export const findAllByUser = (userId: UserId): Promise<AwaitedEdition[]> =>
  memoizedPerRequest(
    allCacheKey(userId),
    async () => {
      const scan = async (): Promise<AwaitedEdition[]> => {
        const snapshot = await awaitedEditions().where('userId', '==', userId).get()
        return snapshot.docs.map((doc) => doc.data())
      }

      const readAt = async (version: string | undefined): Promise<AwaitedEdition[]> => {
        const epochBefore = awaitedWriteEpochOf(userId)
        const unchanged = () => awaitedWriteEpochOf(userId) === epochBefore
        const kept = await findAwaitedSnapshot(userId, version)
        if (kept) {
          if (unchanged()) storeCachedAwaited(userId, version, kept)
          return kept
        }
        const scanned = await scan()
        if (unchanged()) {
          storeCachedAwaited(userId, version, scanned)
          void saveAwaitedSnapshot(userId, version, scanned, epochBefore)
        }
        return scanned
      }

      if (peekCachedAwaited(userId)) {
        const version = await readAwaitedVersion(userId)
        const hit = readCachedAwaited(userId, version)
        if (hit) return hit
        return readAt(version)
      }

      const version = isUserDocInRequestCache(userId)
        ? await readAwaitedVersion(userId)
        : (lastWrittenAwaitedVersionOf(userId) ?? (await readAwaitedVersion(userId)))
      return readAt(version)
    },
    { shareInFlight: true },
  )

/** Every awaited edition, for the scheduled passes: read once per run. */
export const findAll = async (): Promise<AwaitedEdition[]> =>
  (await awaitedEditions().get()).docs.map((doc) => doc.data())

/** The editions awaited since a moment: a range on `awaitedAt`, which its
 *  automatic single-field index serves. */
export const findAwaitedSince = async (since: Date): Promise<AwaitedEdition[]> =>
  (await awaitedEditions().where('awaitedAt', '>', since).get()).docs.map((doc) => doc.data())

/** Every edition awaited under these watch keys, thirty keys a query (the most
 *  an `in` takes). Within a query Firestore answers in document order, as it
 *  does for the whole collection; across several, they are put back in it. */
export const findByWatchKeys = async (keys: readonly string[]): Promise<AwaitedEdition[]> => {
  const unique = [...new Set(keys)]
  if (unique.length === 0) return []
  const parts = await Promise.all(
    chunk(unique, 30).map(async (part) =>
      (await awaitedEditions().where('watchKey', 'in', part).get()).docs.map((doc) => doc.data()),
    ),
  )
  if (parts.length === 1) return parts[0] ?? []
  return parts.flat().sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
}

// One document, written by the hourly pass for the next one. A migration that
// ever deletes or rewrites edition watches must delete it too; without it, the
// next pass reads every edition awaited, as it did before it existed.
const passState = () =>
  db()
    .collection('edition-pass')
    .withConverter(genericDataConverter<EditionPassState>())
    .doc('hourly')

export const findPassState = async (): Promise<EditionPassState | undefined> =>
  (await passState().get()).data()

export const savePassState = async (state: EditionPassState): Promise<void> => {
  await passState().set(withoutAbsentFields(state))
}

/** What the request remembers of these editions, dropped by every write of them. */
const forget = (userId: UserId, ids: readonly AwaitedEditionId[]) => {
  evictFromRequestCache(allCacheKey(userId))
  for (const id of ids) evictFromRequestCache(oneCacheKey(id))
}

export const save = async (awaited: AwaitedEdition): Promise<AwaitedEdition> => {
  const version = newLibraryVersion()
  const batch = db().batch()
  batch.set(awaitedEditions().doc(awaited.id), withoutAbsentFields(awaited))
  enlistAwaitedVersionStamp(awaited.userId, batch, version)
  await batch.commit()
  recordLocalAwaitedWrite(awaited.userId, version)
  forget(awaited.userId, [awaited.id])
  return awaited
}

/** Change what is stored when the transaction runs, not the caller's copy: an
 *  edition the reader stopped awaiting meanwhile stays gone. Undefined when it
 *  is. */
const revise = async (
  id: AwaitedEditionId,
  change: (stored: AwaitedEdition) => AwaitedEdition,
): Promise<AwaitedEdition | undefined> => {
  const version = newLibraryVersion()
  const revised = await transactionally(async (tx) => {
    const ref = awaitedEditions().doc(id)
    const stored = (await tx.get(ref)).data()
    if (!stored) return undefined
    const next = change(stored)
    tx.set(ref, withoutAbsentFields(next))
    stampAwaitedVersionInTransaction(stored.userId, version, tx)
    return next
  })
  if (revised) {
    evictUserDocCache(revised.userId)
    recordLocalAwaitedWrite(revised.userId, version)
    forget(revised.userId, [id])
  }
  return revised
}

export const markNotified = (
  id: AwaitedEditionId,
  notifiedAt: Date,
): Promise<AwaitedEdition | undefined> => revise(id, (stored) => ({ ...stored, notifiedAt }))

export const correctSourceLanguage = (
  id: AwaitedEditionId,
  language: AwaitedEdition['source']['language'],
): Promise<AwaitedEdition | undefined> =>
  revise(id, (stored) => ({ ...stored, source: { ...stored.source, language } }))

const DELETE_BATCH_LIMIT = 400

export const remove = async (userId: UserId, ids: readonly AwaitedEditionId[]): Promise<void> => {
  if (ids.length === 0) return
  const version = newLibraryVersion()
  const slices = chunk(ids, DELETE_BATCH_LIMIT)
  for (let i = 0; i < slices.length; i += 1) {
    const batch = db().batch()
    for (const id of slices[i] ?? []) batch.delete(awaitedEditions().doc(id))
    if (i === slices.length - 1) enlistAwaitedVersionStamp(userId, batch, version)
    await batch.commit()
  }
  recordLocalAwaitedWrite(userId, version)
  forget(userId, ids)
}

export const removeAllByUser = async (userId: UserId): Promise<void> => {
  await Promise.all([deleteAllOwnedBy(awaitedEditions(), userId), removeAwaitedSnapshot(userId)])
  recordLocalAwaitedWrite(userId)
  evictFromRequestCache(allCacheKey(userId))
}

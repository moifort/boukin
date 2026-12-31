import type { WriteBatch } from 'firebase-admin/firestore'
import { chunk } from 'lodash-es'
import type { CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import type { Wish, WishId } from '~/domain/wish/types'
import { db } from '~/system/firebase'
import {
  enlistUserCollectionVersionStamp,
  isUserDocInRequestCache,
  newLibraryVersion,
  noteUserCollectionVersion,
  readUserCollectionVersion,
  stampUserCollectionVersionInTransaction,
} from '~/system/library-version'
import { evictFromRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  lastWrittenUserCollectionVersionOf,
  peekCachedUserCollection,
  readCachedUserCollection,
  recordLocalUserCollectionWrite,
  storeCachedUserCollection,
  userCollectionWriteEpochOf,
} from '~/system/user-collection-cache'
import {
  deleteAllOwnedBy,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// Private: one document per reader and story, naming its reader.
const wishes = () => db().collection('wishes').withConverter(genericDataConverter<Wish>())

const CACHE_TAG = 'wishes'
const DELETE_BATCH_LIMIT = 400
const allCacheKey = (userId: UserId) => `wishes:all:${userId}`

const scanAllByUser = async (userId: UserId): Promise<Wish[]> =>
  (await wishes().where('userId', '==', userId).get()).docs.map((doc) => doc.data())

// The wishlist, HomeWishes, LibraryShelves and HomeOpening read the same list
// in one request, and reuse the cross-request versioned cache validated against
// `users/{userId}.userCollectionVersions.wishes`.
export const findAllByUser = (userId: UserId): Promise<Wish[]> =>
  memoizedPerRequest(
    allCacheKey(userId),
    async () => {
      const scanAt = async (version: string | undefined): Promise<Wish[]> => {
        const epochBefore = userCollectionWriteEpochOf(CACHE_TAG, userId)
        const scanned = await scanAllByUser(userId)
        if (userCollectionWriteEpochOf(CACHE_TAG, userId) === epochBefore) {
          storeCachedUserCollection(CACHE_TAG, userId, version, scanned)
        }
        return scanned
      }
      const peeked = peekCachedUserCollection(CACHE_TAG, userId)
      if (peeked && (isUserDocInRequestCache(userId) || peeked.count >= 2)) {
        const version = await readUserCollectionVersion(userId, CACHE_TAG)
        const hit = readCachedUserCollection<Wish>(CACHE_TAG, userId, version)
        if (hit) return hit
        return scanAt(version)
      }
      if (isUserDocInRequestCache(userId)) {
        return scanAt(await readUserCollectionVersion(userId, CACHE_TAG))
      }
      const localVersion = lastWrittenUserCollectionVersionOf(CACHE_TAG, userId)
      if (localVersion !== undefined) return scanAt(localVersion)
      return scanAllByUser(userId)
    },
    { shareInFlight: true },
  )

/** One wish of the reader by its document id, for one read whatever the
 *  length of their list. Served from the warm cache at zero reads when
 *  `users/{userId}` is already in this request's cache. */
export const findById = async (userId: UserId, id: WishId): Promise<Wish | undefined> => {
  if (
    isUserDocInRequestCache(userId) &&
    peekCachedUserCollection(CACHE_TAG, userId) !== undefined
  ) {
    return (await findAllByUser(userId)).find((wish) => wish.id === id)
  }
  const stored = (await wishes().doc(id).get()).data()
  return stored?.userId === userId ? stored : undefined
}

/** Every cover the wishlists draw, for the nightly pass that copies them. */
export const findCoverUrls = async (): Promise<CoverUrl[]> =>
  (await wishes().select('coverUrl').get()).docs.flatMap(
    (doc) => (doc.data() as Partial<Wish>).coverUrl ?? [],
  )

export const save = async (wish: Wish): Promise<Wish> => {
  const version = newLibraryVersion()
  const batch = db().batch()
  batch.set(wishes().doc(wish.id), withoutAbsentFields(wish))
  enlistUserCollectionVersionStamp(wish.userId, CACHE_TAG, batch, version, false)
  await batch.commit()
  noteUserCollectionVersion(wish.userId, CACHE_TAG, version)
  recordLocalUserCollectionWrite(CACHE_TAG, wish.userId, version)
  evictFromRequestCache(allCacheKey(wish.userId))
  return wish
}

/** Rewrite the reader's wish as it is stored when the transaction runs: one
 *  dropped or answered by the library meanwhile stays gone. Undefined when it
 *  is, or was never theirs. */
export const revise = async (
  userId: UserId,
  id: WishId,
  change: (wish: Wish) => Wish,
): Promise<Wish | undefined> => {
  const version = newLibraryVersion()
  const revised = await transactionally(async (tx) => {
    const ref = wishes().doc(id)
    const stored = (await tx.get(ref)).data()
    if (stored?.userId !== userId) return undefined
    const next = change(stored)
    tx.set(ref, withoutAbsentFields(next))
    stampUserCollectionVersionInTransaction(userId, CACHE_TAG, version, tx)
    return next
  })
  if (revised) {
    noteUserCollectionVersion(userId, CACHE_TAG, version)
    recordLocalUserCollectionWrite(CACHE_TAG, userId, version)
  }
  evictFromRequestCache(allCacheKey(userId))
  return revised
}

// Deletes without reading first: a wish that does not exist is deleted all the
// same, for a write and no read. In the caller's batch when it has one.
export const remove = async (
  userId: UserId,
  ids: readonly WishId[],
  batch?: WriteBatch,
): Promise<void> => {
  if (ids.length === 0) return
  const refs = ids.map((id) => wishes().doc(id))
  if (batch) {
    for (const ref of refs) batch.delete(ref)
    enlistUserCollectionVersionStamp(userId, CACHE_TAG, batch)
    recordLocalUserCollectionWrite(CACHE_TAG, userId)
  } else {
    const version = newLibraryVersion()
    const slices = chunk(refs, DELETE_BATCH_LIMIT)
    for (let i = 0; i < slices.length; i += 1) {
      const own = db().batch()
      for (const ref of slices[i] ?? []) own.delete(ref)
      if (i === slices.length - 1)
        enlistUserCollectionVersionStamp(userId, CACHE_TAG, own, version, false)
      await own.commit()
    }
    noteUserCollectionVersion(userId, CACHE_TAG, version)
    recordLocalUserCollectionWrite(CACHE_TAG, userId, version)
  }
  evictFromRequestCache(allCacheKey(userId))
}

export const removeAllByUser = async (userId: UserId): Promise<void> => {
  await deleteAllOwnedBy(wishes(), userId)
  recordLocalUserCollectionWrite(CACHE_TAG, userId)
  evictFromRequestCache(allCacheKey(userId))
}

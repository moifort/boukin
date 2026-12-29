import type { CollectionReference, DocumentData, WriteBatch } from 'firebase-admin/firestore'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  enlistUserCollectionVersionStamp,
  isUserDocInRequestCache,
  newLibraryVersion,
  noteUserCollectionVersion,
  readUserCollectionVersion,
} from '~/system/library-version'
import {
  evictFromRequestCache,
  isInRequestCache,
  memoizedPerRequest,
  rememberInRequestCache,
} from '~/system/request-cache'
import {
  lastWrittenUserCollectionVersionOf,
  peekCachedUserCollection,
  readCachedUserCollection,
  recordLocalUserCollectionWrite,
  storeCachedUserCollection,
  userCollectionWriteEpochOf,
} from '~/system/user-collection-cache'
import {
  compositeId,
  deleteAllOwnedBy,
  findDocumentsPerRequest,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// The two shapes most private documents take, written once for every
// repository that stores one: a document per user, and a document per user and
// thing they hold an opinion of. Each repository keeps its own collection,
// opened in its own file (the account deletion test reads it there), and exports
// its own names.

type OwnedDocument = DocumentData & { userId: string }

/** One document per user, whose id IS the user: a connection, an
 *  entitlement — there is one of each, nothing else to key it on and nothing
 *  to query. Memoized for the request; a write is remembered, so the rest of
 *  the request reads what was written without asking Firestore again. */
export const oneDocumentPerUser = <T extends OwnedDocument>({
  collection,
  cacheKeyOf,
}: {
  collection: () => CollectionReference<T>
  cacheKeyOf: (userId: T['userId']) => string
}) => ({
  findByUser: (userId: T['userId']): Promise<T | undefined> =>
    memoizedPerRequest(cacheKeyOf(userId), async () =>
      (await collection().doc(userId).get()).data(),
    ),

  /** Every user's document, for a nightly job: one read each. Not memoized —
   *  the job passes over each user once. */
  findAll: async (): Promise<T[]> => (await collection().get()).docs.map((doc) => doc.data()),

  /** A full set rather than a merge: a field the document no longer holds has
   *  to disappear from what is stored. */
  save: async (document: T): Promise<T> => {
    await collection().doc(document.userId).set(withoutAbsentFields(document))
    rememberInRequestCache(cacheKeyOf(document.userId), Promise.resolve(document))
    return document
  },

  /** Rewrite the document from what is stored right now, inside a transaction:
   *  another request may have written it, or deleted it, since this one read it.
   *  Never the memoized copy, which a pass of a minute would write back over
   *  both. `change` answers nothing to leave what is stored alone; the document
   *  as it then stands is answered. */
  revise: async (
    userId: T['userId'],
    change: (current: T | undefined) => T | undefined,
  ): Promise<T | undefined> => {
    const revised = await transactionally(async (tx) => {
      const ref = collection().doc(userId)
      const current = (await tx.get(ref)).data()
      const next = change(current)
      if (!next) return current
      tx.set(ref, withoutAbsentFields(next))
      return next
    })
    rememberInRequestCache(cacheKeyOf(userId), Promise.resolve(revised))
    return revised
  },

  remove: async (userId: T['userId']): Promise<void> => {
    await collection().doc(userId).delete()
    evictFromRequestCache(cacheKeyOf(userId))
  },
})

/** One document per user and thing — an item they rated, one they hearted,
 *  one they turned down — keyed by the pair, which IS the identity: the thing
 *  not held has no document at all, rather than one saying so.
 *
 *  With `cacheTag`, the user's documents are read once per request, shared in
 *  flight with the requests the app sends alongside, and every write forgets
 *  them; one document is then taken from that read when the request holds it. */
export const oneDocumentPerUserAndKey = <T extends OwnedDocument>({
  collection,
  keyOf,
  cacheTag,
}: {
  collection: () => CollectionReference<T>
  keyOf: (document: T) => string
  cacheTag?: string
}) => {
  const idOf = (userId: T['userId'], key: string) => compositeId(userId, key)
  const allCacheKey = (userId: T['userId']) => `${cacheTag}:all:${userId}`
  const oneCacheKeyOf = (id: string) => `${cacheTag}:one:${id}`
  const oneKeysCacheKey = (userId: T['userId']) => `${cacheTag}:one-keys:${userId}`
  const forget = (userId: T['userId'], key?: string) => {
    if (!cacheTag) return
    evictFromRequestCache(allCacheKey(userId))
    if (key !== undefined) {
      evictFromRequestCache(oneCacheKeyOf(idOf(userId, key)))
      return
    }
    if (isInRequestCache(oneKeysCacheKey(userId))) {
      for (const id of memoizedPerRequest(oneKeysCacheKey(userId), () => new Set<string>()))
        evictFromRequestCache(oneCacheKeyOf(id))
      evictFromRequestCache(oneKeysCacheKey(userId))
    }
  }
  const readAll = async (userId: T['userId']): Promise<T[]> =>
    (await collection().where('userId', '==', userId).get()).docs.map((doc) => doc.data())

  const readAllCached = async (userId: T['userId']): Promise<T[]> => {
    if (!cacheTag) return readAll(userId)
    const uid = userId as UserId
    const scanAt = async (version: string | undefined): Promise<T[]> => {
      const epochBefore = userCollectionWriteEpochOf(cacheTag, uid)
      const scanned = await readAll(userId)
      if (userCollectionWriteEpochOf(cacheTag, uid) === epochBefore) {
        storeCachedUserCollection(cacheTag, uid, version, scanned)
      }
      return scanned
    }
    const peeked = peekCachedUserCollection(cacheTag, uid)
    if (peeked && (isUserDocInRequestCache(uid) || peeked.count >= 2)) {
      const version = await readUserCollectionVersion(uid, cacheTag)
      const hit = readCachedUserCollection<T>(cacheTag, uid, version)
      if (hit) return hit
      return scanAt(version)
    }
    if (isUserDocInRequestCache(uid)) {
      return scanAt(await readUserCollectionVersion(uid, cacheTag))
    }
    const localVersion = lastWrittenUserCollectionVersionOf(cacheTag, uid)
    if (localVersion !== undefined) return scanAt(localVersion)
    return readAll(userId)
  }

  const findAllByUser = (userId: T['userId']): Promise<T[]> =>
    cacheTag
      ? memoizedPerRequest(allCacheKey(userId), () => readAllCached(userId), {
          shareInFlight: true,
        })
      : readAll(userId)

  return {
    findAllByUser,

    findOne: async (userId: T['userId'], key: string): Promise<T | undefined> => {
      if (cacheTag) {
        if (
          isInRequestCache(allCacheKey(userId)) ||
          (isUserDocInRequestCache(userId as UserId) &&
            peekCachedUserCollection(cacheTag, userId as UserId) !== undefined)
        )
          return (await findAllByUser(userId)).find((document) => keyOf(document) === key)
        const id = idOf(userId, key)
        memoizedPerRequest(oneKeysCacheKey(userId), () => new Set<string>()).add(id)
        const [found] = await findDocumentsPerRequest(collection(), [id], oneCacheKeyOf)
        return found
      }
      return (await collection().doc(idOf(userId, key)).get()).data()
    },

    /** Enlisted in the caller's batch when it gives one. */
    save: async (document: T, batch?: WriteBatch): Promise<T> => {
      const key = keyOf(document)
      const ref = collection().doc(idOf(document.userId, key))
      const data = withoutAbsentFields(document)
      if (batch) {
        batch.set(ref, data)
        if (cacheTag) {
          enlistUserCollectionVersionStamp(document.userId as UserId, cacheTag, batch)
          recordLocalUserCollectionWrite(cacheTag, document.userId as UserId)
        }
      } else if (cacheTag) {
        const version = newLibraryVersion()
        const own = db().batch()
        own.set(ref, data)
        enlistUserCollectionVersionStamp(document.userId as UserId, cacheTag, own, version, false)
        await own.commit()
        noteUserCollectionVersion(document.userId as UserId, cacheTag, version)
        recordLocalUserCollectionWrite(cacheTag, document.userId as UserId, version)
      } else {
        await ref.set(data)
      }
      forget(document.userId, key)
      return document
    },

    remove: async (userId: T['userId'], key: string, batch?: WriteBatch): Promise<void> => {
      const ref = collection().doc(idOf(userId, key))
      if (batch) {
        batch.delete(ref)
        if (cacheTag) {
          enlistUserCollectionVersionStamp(userId as UserId, cacheTag, batch)
          recordLocalUserCollectionWrite(cacheTag, userId as UserId)
        }
      } else if (cacheTag) {
        const version = newLibraryVersion()
        const own = db().batch()
        own.delete(ref)
        enlistUserCollectionVersionStamp(userId as UserId, cacheTag, own, version, false)
        await own.commit()
        noteUserCollectionVersion(userId as UserId, cacheTag, version)
        recordLocalUserCollectionWrite(cacheTag, userId as UserId, version)
      } else {
        await ref.delete()
      }
      forget(userId, key)
    },

    removeAllByUser: async (userId: T['userId']): Promise<void> => {
      await deleteAllOwnedBy(collection(), userId)
      if (cacheTag) recordLocalUserCollectionWrite(cacheTag, userId as UserId)
      forget(userId)
    },
  }
}

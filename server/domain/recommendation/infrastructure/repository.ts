import type { Recommendation } from '~/domain/recommendation/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import {
  bumpUserCollectionVersions,
  enlistUserCollectionVersionStamp,
  isUserDocInRequestCache,
  newLibraryVersion,
  noteUserCollectionVersion,
  readUserCollectionVersion,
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
  deleteInBatches,
  genericDataConverter,
  withoutAbsentFields,
} from '~/utils/firestore'

// Private to the reader a book was recommended to, who owns the document; it
// names its sender in `fromUserId`.
const recommendations = () =>
  db().collection('recommendations').withConverter(genericDataConverter<Recommendation>())

const CACHE_TAG = 'recommendations'
const receivedKey = (userId: UserId) => `recommendations:received:${userId}`

const readAllReceived = async (userId: UserId): Promise<Recommendation[]> => {
  const snapshot = await recommendations().where('userId', '==', userId).get()
  return snapshot.docs.map((doc) => doc.data())
}

const readReceivedCached = async (userId: UserId): Promise<Recommendation[]> => {
  const scanAt = async (version: string | undefined): Promise<Recommendation[]> => {
    const epochBefore = userCollectionWriteEpochOf(CACHE_TAG, userId)
    const scanned = await readAllReceived(userId)
    if (userCollectionWriteEpochOf(CACHE_TAG, userId) === epochBefore) {
      storeCachedUserCollection(CACHE_TAG, userId, version, scanned)
    }
    return scanned
  }
  const peeked = peekCachedUserCollection(CACHE_TAG, userId)
  if (peeked && (isUserDocInRequestCache(userId) || peeked.count >= 2)) {
    const version = await readUserCollectionVersion(userId, CACHE_TAG)
    const hit = readCachedUserCollection<Recommendation>(CACHE_TAG, userId, version)
    if (hit) return hit
    return scanAt(version)
  }
  if (isUserDocInRequestCache(userId)) {
    return scanAt(await readUserCollectionVersion(userId, CACHE_TAG))
  }
  const localVersion = lastWrittenUserCollectionVersionOf(CACHE_TAG, userId)
  if (localVersion !== undefined) return scanAt(localVersion)
  return readAllReceived(userId)
}

// The hero, the headlines and the agenda read the same list in one request,
// and warm instances serve it from the cross-request versioned cache validated
// against `users/{userId}` (shared with `languageOfReader` at zero extra cost).
export const findReceived = (userId: UserId): Promise<Recommendation[]> =>
  memoizedPerRequest(receivedKey(userId), () => readReceivedCached(userId), {
    shareInFlight: true,
  })

export const findSentBy = async (fromUserId: UserId): Promise<Recommendation[]> => {
  const snapshot = await recommendations().where('fromUserId', '==', fromUserId).get()
  return snapshot.docs.map((doc) => doc.data())
}

export const saveAll = async (items: readonly Recommendation[]): Promise<void> => {
  if (items.length === 0) return
  const recipients = [...new Set(items.map((item) => item.userId))]
  const version = newLibraryVersion()
  const batch = db().batch()
  for (const item of items) batch.set(recommendations().doc(item.id), withoutAbsentFields(item))
  for (const userId of recipients)
    enlistUserCollectionVersionStamp(userId, CACHE_TAG, batch, version, false)
  await batch.commit()
  for (const userId of recipients) {
    noteUserCollectionVersion(userId, CACHE_TAG, version)
    recordLocalUserCollectionWrite(CACHE_TAG, userId, version)
    evictFromRequestCache(receivedKey(userId))
  }
}

export const save = async (item: Recommendation): Promise<Recommendation> => {
  await saveAll([item])
  return item
}

export const removeAllReceived = async (userId: UserId): Promise<void> => {
  await deleteAllOwnedBy(recommendations(), userId)
  recordLocalUserCollectionWrite(CACHE_TAG, userId)
  evictFromRequestCache(receivedKey(userId))
}

// What a reader sent goes with them: their friends no longer see it.
export const removeAllSent = async (fromUserId: UserId): Promise<void> => {
  const sent = await findSentBy(fromUserId)
  await deleteInBatches(sent.map((item) => recommendations().doc(item.id)))
  const recipients = [...new Set(sent.map((item) => item.userId))]
  await bumpUserCollectionVersions(db(), recipients, [CACHE_TAG])
  for (const userId of recipients) {
    recordLocalUserCollectionWrite(CACHE_TAG, userId)
    evictFromRequestCache(receivedKey(userId))
  }
}

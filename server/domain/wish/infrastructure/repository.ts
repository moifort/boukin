import type { WriteBatch } from 'firebase-admin/firestore'
import type { CoverUrl } from '~/domain/book/types'
import type { UserId } from '~/domain/shared/types'
import type { Wish, WishId } from '~/domain/wish/types'
import { db } from '~/system/firebase'
import { evictFromRequestCache, memoizedPerRequest } from '~/system/request-cache'
import {
  deleteAllOwnedBy,
  deleteInBatches,
  genericDataConverter,
  transactionally,
  withoutAbsentFields,
} from '~/utils/firestore'

// Private: one document per reader and story, naming its reader.
const wishes = () => db().collection('wishes').withConverter(genericDataConverter<Wish>())

const allCacheKey = (userId: UserId) => `wishes:all:${userId}`

// The wishlist and the pile's rail read the same list in one request.
export const findAllByUser = (userId: UserId): Promise<Wish[]> =>
  memoizedPerRequest(
    allCacheKey(userId),
    async () => {
      const snapshot = await wishes().where('userId', '==', userId).get()
      return snapshot.docs.map((doc) => doc.data())
    },
    { shareInFlight: true },
  )

/** One wish of the reader by its document id, for one read whatever the
 *  length of their list. */
export const findById = async (userId: UserId, id: WishId): Promise<Wish | undefined> => {
  const stored = (await wishes().doc(id).get()).data()
  return stored?.userId === userId ? stored : undefined
}

/** Every cover the wishlists draw, for the nightly pass that copies them. */
export const findCoverUrls = async (): Promise<CoverUrl[]> =>
  (await wishes().select('coverUrl').get()).docs.flatMap(
    (doc) => (doc.data() as Partial<Wish>).coverUrl ?? [],
  )

export const save = async (wish: Wish): Promise<Wish> => {
  await wishes().doc(wish.id).set(withoutAbsentFields(wish))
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
  const revised = await transactionally(async (tx) => {
    const ref = wishes().doc(id)
    const stored = (await tx.get(ref)).data()
    if (stored?.userId !== userId) return undefined
    const next = change(stored)
    tx.set(ref, withoutAbsentFields(next))
    return next
  })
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
  const refs = ids.map((id) => wishes().doc(id))
  if (batch) for (const ref of refs) batch.delete(ref)
  else await deleteInBatches(refs)
  evictFromRequestCache(allCacheKey(userId))
}

export const removeAllByUser = async (userId: UserId): Promise<void> => {
  await deleteAllOwnedBy(wishes(), userId)
  evictFromRequestCache(allCacheKey(userId))
}

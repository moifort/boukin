import type { NotificationSettings } from '~/domain/notification/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import { genericDataConverter, transactionally, withoutAbsentFields } from '~/utils/firestore'

// One document per reader, keyed by the reader, in a flat top-level collection.
const settings = () =>
  db()
    .collection('notification-settings')
    .withConverter(genericDataConverter<NotificationSettings>())

export const findByUser = async (userId: UserId): Promise<NotificationSettings | undefined> =>
  (await settings().doc(userId).get()).data()

/** Rewrite the reader's settings from what is stored right now, inside a
 *  transaction: switching an alert on also registers the phone, and the two
 *  mutations arrive together, each to write the whole document back. */
export const revise = (
  userId: UserId,
  change: (current: NotificationSettings | undefined) => NotificationSettings,
): Promise<NotificationSettings> =>
  transactionally(async (tx) => {
    const ref = settings().doc(userId)
    const revised = change((await tx.get(ref)).data())
    tx.set(ref, withoutAbsentFields(revised))
    return revised
  })

export const remove = async (userId: UserId): Promise<void> => {
  await settings().doc(userId).delete()
}

import type { DeviceToken, NotificationSettings } from '~/domain/notification/types'
import type { UserId } from '~/domain/shared/types'
import { db } from '~/system/firebase'
import { genericDataConverter, transactionally, withoutAbsentFields } from '~/utils/firestore'

// One document per reader, keyed by the reader, in a flat top-level collection.
// `tokens` repeats those of `devices`, for a device to be found by: Firestore
// matches a whole element of an array, never one of its fields.
type StoredSettings = NotificationSettings & { tokens?: DeviceToken[] }
const settings = () =>
  db().collection('notification-settings').withConverter(genericDataConverter<StoredSettings>())

export const findByUser = async (userId: UserId): Promise<NotificationSettings | undefined> =>
  settingsOf((await settings().doc(userId).get()).data())

/** The other readers a device is still registered for. */
export const findOtherReadersOf = async (token: DeviceToken, userId: UserId): Promise<UserId[]> => {
  const found = await settings().where('tokens', 'array-contains', token).get()
  return found.docs.map((doc) => doc.data().userId).filter((id) => id !== userId)
}

const settingsOf = (stored: StoredSettings | undefined): NotificationSettings | undefined => {
  if (!stored) return undefined
  const { tokens: _, ...kept } = stored
  return kept
}

/** Rewrite the reader's settings from what is stored right now, inside a
 *  transaction: switching an alert on also registers the phone, and the two
 *  mutations arrive together, each to write the whole document back. */
export const revise = (
  userId: UserId,
  change: (current: NotificationSettings | undefined) => NotificationSettings,
): Promise<NotificationSettings> =>
  transactionally(async (tx) => {
    const ref = settings().doc(userId)
    const revised = change(settingsOf((await tx.get(ref)).data()))
    tx.set(
      ref,
      withoutAbsentFields({ ...revised, tokens: revised.devices.map(({ token }) => token) }),
    )
    return revised
  })

export const remove = async (userId: UserId): Promise<void> => {
  await settings().doc(userId).delete()
}

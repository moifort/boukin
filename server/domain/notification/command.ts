import {
  emptySettings,
  withAlert,
  withDevice,
  withoutDevices,
} from '~/domain/notification/business-rules'
import * as repository from '~/domain/notification/infrastructure/repository'
import type { AlertKind, DeviceToken, NotificationSettings } from '~/domain/notification/types'
import type { UserId } from '~/domain/shared/types'
import type { PushEnvironment } from '~/system/apns'

export namespace NotificationCommand {
  /** Remember where to reach the reader. Called by the app on every launch with
   *  notifications allowed, so a token APNs rotated is picked up. A phone is one
   *  reader's: whoever signed out of it without the server hearing of it — off
   *  the network — stops being alerted there. One query a launch. */
  export const registerDevice = async (
    userId: UserId,
    token: DeviceToken,
    environment: PushEnvironment,
    now = new Date(),
  ): Promise<NotificationSettings> => {
    const [registered, others] = await Promise.all([
      repository.revise(userId, (current) =>
        withDevice(current ?? emptySettings(userId, now), token, environment, now),
      ),
      repository.findOtherReadersOf(token, userId),
    ])
    await Promise.all(others.map((other) => forgetDevices(other, [token], now)))
    return registered
  }

  /** Forget a device: the reader signed out of it, or APNs said it is gone. */
  export const forgetDevices = async (
    userId: UserId,
    tokens: readonly DeviceToken[],
    now = new Date(),
  ): Promise<NotificationSettings> =>
    repository.revise(userId, (current) =>
      withoutDevices(current ?? emptySettings(userId, now), tokens, now),
    )

  export const setAlert = async (
    userId: UserId,
    kind: AlertKind,
    enabled: boolean,
    now = new Date(),
  ): Promise<NotificationSettings> =>
    repository.revise(userId, (current) =>
      withAlert(current ?? emptySettings(userId, now), kind, enabled, now),
    )

  export const deleteForUser = async (userId: UserId): Promise<void> => repository.remove(userId)
}

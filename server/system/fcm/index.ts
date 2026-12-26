import type { TokenMessage } from 'firebase-admin/messaging'
import type { PushMessage, PushOutcome } from '~/system/apns'
import * as firebase from '~/system/firebase'
import { createLogger } from '~/system/logger'

const logger = createLogger('fcm')

// The error codes FCM answers for a token that will never work again: the app was
// uninstalled, or the token was rotated.
const GONE = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
])

/** The message FCM is handed. It carries no Android `tag`: two alerts of one tag replace each
 *  other in the notification drawer, so of two volumes out the same morning, or two friends'
 *  invitations, only the last was left. The kind and the words travel as data instead: a tap on
 *  an alert the system drew hands the app nothing else. No channel is named either: the app's own
 *  default channel takes it, so the app can replace its channel without the server following. */
export const fcmMessageOf = (token: string, message: PushMessage): TokenMessage => ({
  token,
  notification: { title: message.title, body: message.body },
  android: { priority: 'high' },
  data: {
    body: message.body,
    ...(message.threadId ? { kind: message.threadId } : {}),
    ...(message.link ? { link: message.link } : {}),
  },
})

export namespace Fcm {
  /** Send one notification to one Android device through Firebase Cloud Messaging. The
   *  runtime's own credentials sign the request, which needs the runtime service account to
   *  hold roles/firebasecloudmessaging.admin (infra/function.tf). */
  export const send = async (token: string, message: PushMessage): Promise<PushOutcome> => {
    try {
      // Loaded on the first push rather than with the bundle: the Messaging
      // client is some 50 ms of a cold start on a Mac, and only the morning
      // passes and a few writes send one.
      await firebase.ensureFirebase?.()
      const { getMessaging } = await import('firebase-admin/messaging')
      await getMessaging().send(fcmMessageOf(token, message))
      return 'sent'
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code && GONE.has(code)) return 'unregistered'
      logger.warn('fcm push failed', { error, code })
      return 'failed'
    }
  }
}

import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { UserId } from '~/domain/shared/types'
import type { PushOutcome } from '~/system/apns'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const sent: { token: string; title: string }[] = []
let answer: PushOutcome = 'sent'
mock.module('~/system/apns', () => ({
  Apns: {
    send: async (device: { token: string }, message: { title: string }) => {
      sent.push({ token: device.token, title: message.title })
      return answer
    },
  },
}))

const fcmSent: { token: string; title: string }[] = []
let fcmAnswer: PushOutcome = 'sent'
mock.module('~/system/fcm', () => ({
  Fcm: {
    send: async (token: string, message: { title: string }) => {
      fcmSent.push({ token, title: message.title })
      return fcmAnswer
    },
  },
}))

const { NotificationCommand } = await import('~/domain/notification/command')
const { NotificationQuery } = await import('~/domain/notification/query')
const { NotificationUseCase } = await import('~/domain/notification/use-case')
const { DeviceToken } = await import('~/domain/notification/primitives')

const reader = 'reader' as UserId
const phone = DeviceToken('a'.repeat(64))
const alert = {
  kind: 'translation' as const,
  title: 'Enfin traduit',
  body: '« Projet Dernière Chance » est disponible en français.',
}

beforeEach(() => {
  resetFakeFirestore()
  sent.length = 0
  answer = 'sent'
  fcmSent.length = 0
  fcmAnswer = 'sent'
})

// Switching an alert on also registers the phone: the two mutations leave the
// app together, and each used to write the whole document back.
describe('two changes arriving together', () => {
  test('keep both the switch and the phone', async () => {
    await NotificationCommand.setAlert(reader, 'digest', false)

    await Promise.all([
      NotificationCommand.registerDevice(reader, phone, 'production'),
      NotificationCommand.setAlert(reader, 'digest', true),
    ])

    const settings = await NotificationQuery.settings(reader)
    expect(settings.devices.map(({ token }) => token)).toEqual([phone])
    expect(settings.alerts).toContain('digest')
  })
})

// Signing out off the network leaves the phone registered to the reader who left.
describe('a phone another reader signs in on', () => {
  const next = 'next-reader' as UserId

  test('no longer hears the alerts of the one who left', async () => {
    const tablet = DeviceToken('b'.repeat(64))
    await NotificationCommand.registerDevice(reader, phone, 'production')
    await NotificationCommand.registerDevice(reader, tablet, 'production')

    await NotificationCommand.registerDevice(next, phone, 'production')

    await NotificationUseCase.notify(reader, alert)
    expect(sent.map(({ token }) => token)).toEqual([tablet])
    await NotificationUseCase.notify(next, alert)
    expect(sent.map(({ token }) => token)).toEqual([tablet, phone])
  })
})

describe('pushing an alert', () => {
  test('reaches every device of a reader, the alert being on by default', async () => {
    await NotificationCommand.registerDevice(reader, phone, 'production')

    expect(await NotificationUseCase.notify(reader, alert)).toBe('delivered')
    expect(sent).toEqual([{ token: phone, title: 'Enfin traduit' }])
  })

  test('stays silent for an alert the reader switched off', async () => {
    await NotificationCommand.registerDevice(reader, phone, 'production')
    await NotificationCommand.setAlert(reader, 'translation', false)

    expect(await NotificationUseCase.notify(reader, alert)).toBe('switched-off')
    expect(sent).toEqual([])
  })

  test('says no device heard an alert when none is registered', async () => {
    expect(await NotificationUseCase.notify(reader, alert)).toBe('undelivered')
  })

  test('says no device heard an alert when every one refused it', async () => {
    await NotificationCommand.registerDevice(reader, phone, 'production')
    answer = 'failed'

    expect(await NotificationUseCase.notify(reader, alert)).toBe('undelivered')
  })

  test('forgets a device APNs says is gone', async () => {
    await NotificationCommand.registerDevice(reader, phone, 'production')
    answer = 'unregistered'

    await NotificationUseCase.notify(reader, alert)

    expect((await NotificationQuery.settings(reader)).devices).toEqual([])
  })
})

describe('pushing an alert to an Android phone', () => {
  const android = DeviceToken(`fcm-token:${'A1_b-'.repeat(30)}`)

  test('goes through FCM, an iPhone of the same reader through APNs', async () => {
    await NotificationCommand.registerDevice(reader, phone, 'production')
    await NotificationCommand.registerDevice(reader, android, 'fcm')

    expect(await NotificationUseCase.notify(reader, alert)).toBe('delivered')

    expect(fcmSent).toEqual([{ token: android as string, title: alert.title }])
    expect(sent).toEqual([{ token: phone as string, title: alert.title }])
  })

  test('forgets a phone FCM reports gone', async () => {
    await NotificationCommand.registerDevice(reader, android, 'fcm')
    fcmAnswer = 'unregistered'

    expect(await NotificationUseCase.notify(reader, alert)).toBe('undelivered')
    expect((await NotificationQuery.settings(reader)).devices).toEqual([])
  })
})

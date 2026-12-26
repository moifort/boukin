import { beforeEach, describe, expect, mock, test } from 'bun:test'

const sent: { data?: Record<string, string>; notification?: object }[] = []
mock.module('~/system/firebase', () => ({ db: () => ({}), ensureFirebase: async () => {} }))
mock.module('firebase-admin/messaging', () => ({
  getMessaging: () => ({
    send: async (message: (typeof sent)[number]) => {
      sent.push(message)
      return 'id'
    },
  }),
}))

const { Fcm } = await import('~/system/fcm')

beforeEach(() => {
  sent.length = 0
})

describe('an alert to an Android phone', () => {
  test('repeats its kind and its text in data, beside the link', async () => {
    await Fcm.send('token', {
      title: 'Sortie',
      body: 'Malice est sorti',
      threadId: 'translation',
      link: 'shiori://home',
    })
    expect(sent[0]?.data).toEqual({
      kind: 'translation',
      body: 'Malice est sorti',
      link: 'shiori://home',
    })
    expect(sent[0]?.notification).toEqual({ title: 'Sortie', body: 'Malice est sorti' })
  })

  test('one without a kind or a link carries its text alone', async () => {
    await Fcm.send('token', { title: 'Boukin', body: 'Bonjour' })
    expect(sent[0]?.data).toEqual({ body: 'Bonjour' })
  })
})

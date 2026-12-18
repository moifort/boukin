import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { invitationAlertStartsOn } = await import(
  '~/system/migration/migrations/078-invitation-alert-starts-on'
)

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

describe('the invitation alert', () => {
  test('starts on for the readers who hear something, off for the ones who hear nothing', async () => {
    fake.seed('notification-settings', 'bob', { userId: 'bob', alerts: ['digest'] })
    fake.seed('notification-settings', 'ann', { userId: 'ann', alerts: [] })

    expect(await invitationAlertStartsOn.migrate({ db: fakeDb() })).toEqual({
      ok: true,
      transformed: 1,
    })
    expect(fake.data('notification-settings', 'bob')?.alerts).toEqual(['digest', 'invitation'])
    expect(fake.data('notification-settings', 'ann')?.alerts).toEqual([])
  })

  test('is left as it is for a reader who has it already', async () => {
    fake.seed('notification-settings', 'bob', { userId: 'bob', alerts: ['invitation'] })

    expect(await invitationAlertStartsOn.migrate({ db: fakeDb() })).toEqual({
      ok: true,
      transformed: 0,
    })
  })
})

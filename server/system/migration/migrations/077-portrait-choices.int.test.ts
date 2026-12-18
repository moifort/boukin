import { expect, mock, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
const { portraitChoicesFor } = await import('~/system/migration/migrations/077-portrait-choices')

test('only replaces the specified draw, preserving private backups and later choices', async () => {
  const fake = resetFakeFirestore()
  const original = {
    firstName: 'Alex',
    avatar: { kind: 'hero', hero: 'carl' },
    portraitAssigned: true,
    avatarBeforePortraits: { kind: 'photo', path: 'avatars/old.jpg' },
  }
  const profiles = {
    target: original,
    namesake: original,
    changed: { ...original, avatar: { kind: 'hero', hero: 'mulan' } },
    photo: { ...original, avatar: original.avatarBeforePortraits },
    pending: { ...original, portraitAssigned: false },
  }
  Object.entries(profiles).forEach(([userId, profile]) => {
    fake.seed('users', userId, { ...profile, userId })
  })
  const key = (id: string) =>
    createHash('sha256').update(`illustrated-portraits:${id}:carl`).digest('hex')
  const migration = portraitChoicesFor({
    [key('target')]: 'katia',
    [key('changed')]: 'katia',
    [key('photo')]: 'katia',
    [key('pending')]: 'katia',
  })
  expect(await migration.migrate({ db: fakeDb() })).toEqual({ ok: true, transformed: 1 })
  expect(fake.queryReads).toBe(1)
  expect(fake.docReads).toBe(0)
  expect(await migration.migrate({ db: fakeDb() })).toEqual({ ok: true, transformed: 0 })
  Object.entries(profiles).forEach(([userId, profile]) => {
    expect(fake.data('users', userId)).toEqual({
      ...profile,
      userId,
      avatar: userId === 'target' ? { kind: 'hero', hero: 'katia' } : profile.avatar,
    })
  })
})

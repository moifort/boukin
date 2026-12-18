import { describe, expect, mock, test } from 'bun:test'
import { AVATAR_HEROES } from '~/domain/user/types'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))
const { illustratedPortraits } = await import(
  '~/system/migration/migrations/076-illustrated-portraits'
)

describe('illustrated portraits', () => {
  test('assigns every profile once, retaining prior choices and ignoring version markers', async () => {
    const fake = resetFakeFirestore()
    const choices = [
      { kind: 'photo', path: 'avatars/u0/1.jpg' },
      { kind: 'hero', hero: 'carl' },
      { kind: 'initials', color: 'blue' },
      null,
    ]
    const ids = choices.map((avatar, index) => {
      const userId = `u${index}`
      fake.seed('users', userId, {
        userId,
        firstName: 'Alix',
        libraryVersion: 42,
        ...(avatar ? { avatar } : {}),
      })
      return userId
    })
    fake.seed('users', 'pending', { libraryVersion: 3 })
    const fresh = { userId: 'new', portraitAssigned: true, avatar: { kind: 'hero', hero: 'mongo' } }
    fake.seed('users', 'new', fresh)
    expect(await illustratedPortraits.migrate({ db: fakeDb() })).toEqual({
      ok: true,
      transformed: 4,
    })
    expect(fake.queryReads).toBe(1)
    expect(fake.docReads).toBe(0)
    expect(fake.data('users', 'pending')).toEqual({ libraryVersion: 3 })
    expect(fake.data('users', 'new')).toEqual(fresh)
    const saved = () => ids.map((id) => fake.data('users', id))
    const after = saved()
    expect(after.map((p) => p?.avatarBeforePortraits)).toEqual(choices)
    expect(after.every((p) => p?.firstName === 'Alix' && p.libraryVersion === 42)).toBe(true)
    const portraits = after.map((profile) => profile?.avatar as { hero?: string } | undefined)
    expect(portraits).toEqual(ids.map(() => ({ kind: 'hero', hero: expect.any(String) })))
    expect(portraits.every((avatar) => AVATAR_HEROES.some((hero) => hero === avatar?.hero))).toBe(
      true,
    )
    expect(await illustratedPortraits.migrate({ db: fakeDb() })).toEqual({
      ok: true,
      transformed: 0,
    })
    expect(saved()).toEqual(after)
  })

  test('supports more accounts than fit in one batch', async () => {
    const fake = resetFakeFirestore()
    Array.from({ length: 501 }, (_, i) => fake.seed('users', String(i), { userId: String(i) }))
    expect(await illustratedPortraits.migrate({ db: fakeDb() })).toEqual({
      ok: true,
      transformed: 501,
    })
    expect(fake.data('users', '500')?.portraitAssigned).toBe(true)
  })
})

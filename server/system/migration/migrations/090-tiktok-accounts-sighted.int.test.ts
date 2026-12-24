import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { tiktokAccountsSighted } =
  await import('~/system/migration/migrations/090-tiktok-accounts-sighted')

const READER = 'e3622ZmIwCard6wyiVyAaWXGfSY2'
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => tiktokAccountsSighted.migrate({ db: fakeDb() })

describe('two TikTok accounts sighted for one reader', () => {
  test('Altharic dated from his book, alicebrun from now, nobody else touched', async () => {
    fake.seed('books', 'b', {
      userId: READER,
      recommendation: { recommenderName: 'Altharic' },
      addedAt: new Date('2026-08-12'),
    })
    fake.seed('books', 'other', {
      userId: 'someone-else',
      recommendation: { recommenderName: 'Altharic' },
    })
    const before = Date.now()

    expect(await run()).toEqual({ ok: true, transformed: 2 })
    const altharic = fake.data('influencer-sightings', `${READER}~altharic`)
    expect(altharic?.handle).toBe('Altharic')
    expect(altharic?.platforms).toEqual(['tiktok'])
    expect(altharic?.lastSeenAt).toEqual(new Date('2026-08-12'))
    const alice = fake.data('influencer-sightings', `${READER}~alicebrun`)
    expect(alice?.handle).toBe('alicebrun')
    expect(alice?.platforms).toEqual(['tiktok'])
    expect((alice?.lastSeenAt as Date).getTime()).toBeGreaterThanOrEqual(before)
    expect(fake.data('influencer-sightings', 'someone-else~altharic')).toBeNull()
  })

  test('leaves a sighting already there, and a second run writes nothing', async () => {
    fake.seed('influencer-sightings', `${READER}~altharic`, {
      userId: READER,
      key: 'altharic',
      handle: 'Altharic',
      platforms: ['instagram'],
      lastSeenAt: new Date('2026-12-01'),
    })

    expect(await run()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('influencer-sightings', `${READER}~altharic`)?.platforms).toEqual([
      'instagram',
    ])
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})

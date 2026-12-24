import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'

mock.module('~/system/firebase', () => ({ db: fakeDb }))

const { awaitedRecommendersSighted } =
  await import('~/system/migration/migrations/092-awaited-recommenders-sighted')

const READER = 'e3622ZmIwCard6wyiVyAaWXGfSY2'
const CITE = `${READER}--cite-des-permutants--greg-egan--audiobook--fr`
let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
})

const run = () => awaitedRecommendersSighted.migrate({ db: fakeDb() })

const awaited = (id: string, userId: string, source: object, day = '2026-12-23') =>
  fake.seed('awaited-editions', id, {
    id,
    userId,
    source: { ownerId: userId, title: id, ...source },
    awaitedAt: new Date(day),
  })

const sighted = (key: string, day: string) =>
  fake.seed('influencer-sightings', `${READER}~${key}`, {
    userId: READER,
    key,
    handle: key,
    platforms: ['tiktok'],
    lastSeenAt: new Date(day),
  })

describe('the accounts named on awaited editions, sighted', () => {
  test('files the misspelt account under its real handle, its networks and heart kept', async () => {
    sighted('alicebrun', '2026-12-24')
    fake.seed('influencer-favorites', `${READER}~alicebrun`, { userId: READER, key: 'alicebrun' })
    awaited('veuf', READER, { recommenderName: 'Alicebruns' })
    awaited('silence', READER, { recommenderName: 'Alicebruns' }, '2026-12-22')

    expect((await run()).ok).toBe(true)

    expect(fake.data('influencer-sightings', `${READER}~alicebrun`)).toBeNull()
    expect(fake.data('influencer-sightings', `${READER}~alicebruns`)).toEqual({
      userId: READER,
      key: 'alicebruns',
      handle: 'Alicebruns',
      platforms: ['tiktok'],
      lastSeenAt: new Date('2026-12-23'),
    })
    expect(fake.data('influencer-favorites', `${READER}~alicebrun`)).toBeNull()
    expect(fake.data('influencer-favorites', `${READER}~alicebruns`)?.key).toBe('alicebruns')
  })

  test('gives an edition the account its scan named, in place of the friend', async () => {
    sighted('altharic', '2026-08-12')
    awaited(CITE, READER, { ownerId: 'a-friend', bookId: 'their-copy' }, '2026-12-19')

    await run()

    const edition = fake.data('awaited-editions', CITE)
    expect(edition?.source).toEqual({
      ownerId: READER,
      title: CITE,
      recommenderName: 'Altharic',
    })
    expect(edition?.origin).toBe('scan')
    expect(edition?.awaitedAt).toEqual(new Date('2026-12-19'))
    const altharic = fake.data('influencer-sightings', `${READER}~altharic`)
    expect(altharic?.lastSeenAt).toEqual(new Date('2026-12-22T19:54:41.411Z'))
    expect(altharic?.platforms).toEqual(['tiktok'])
  })

  test('sights every reader’s accounts, never a friend, and a second run writes nothing', async () => {
    awaited('one', 'reader-2', { recommenderName: '@lea' })
    awaited('two', 'reader-2', { ownerId: 'a-friend' })

    expect(await run()).toEqual({ ok: true, transformed: 1 })
    expect(fake.data('influencer-sightings', 'reader-2~@lea')?.platforms).toEqual([])
    expect(await run()).toEqual({ ok: true, transformed: 0 })
  })
})
